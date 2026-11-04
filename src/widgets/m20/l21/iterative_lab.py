"""Tres rondas DPO iterativo con juez NF4 y evaluación separada."""
import gc, hashlib, json, math, os, random, re
from collections import defaultdict
from collections.abc import Mapping
from pathlib import Path
import numpy as np
import torch
from datasets import load_dataset
from huggingface_hub import snapshot_download
from peft import PeftModel
from safetensors.torch import load_file
from torch.nn import functional as F
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

QUICK=os.getenv('ORYON_QUICK')=='1'
POLICY_DTYPE=torch.bfloat16 if QUICK else torch.float32
OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
DPO=Path(os.getenv('ORYON_DPO_DIR','./oryon-dpo'))
REWARD=Path(os.getenv('ORYON_REWARD_DIR','./oryon-reward'))
OUT=Path(os.getenv('ORYON_ITERATIVE_DIR','./oryon-iterative'))
LOCAL=os.getenv('ORYON_REWARD_JSONL','')
MODEL='Qwen/Qwen2.5-0.5B-Instruct'
REV='7ae557604adf67be50417f59c2c2f167def9a775'
JUDGE='Qwen/Qwen2.5-0.5B-Instruct' if QUICK else 'Qwen/Qwen2.5-3B-Instruct'
JUDGE_REV='7ae557604adf67be50417f59c2c2f167def9a775' if QUICK else 'aa8e72537993ba99e69dfaafa59ed015b17504d1'
DATA='HuggingFaceH4/ultrafeedback_binarized'
DATA_REV='3949bf5f8c17c394422ccfab0c31ea9c20bdeb85'
SEED=2121; BETA=float(os.getenv('ORYON_DPO_BETA','.1')); MAX_CONTEXT=384; ROUNDS=3
if not math.isfinite(BETA) or BETA<=0: raise ValueError('ORYON_DPO_BETA debe ser finito y positivo')
N_TRAIN,N_VAL,N_TEST=(2,2,2) if QUICK else (64,16,16)
STEPS_PER_ROUND=1 if QUICK else 64
MAX_NEW=24 if QUICK else 128
MAX_ATTEMPTS=12 if QUICK else 24
torch.set_num_threads(1)

# Mismas funciones de la celda DPO anterior.
def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()

def normal(text): return ' '.join(text.split()).casefold()

def file_hash(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for b in iter(lambda:f.read(1048576),b''): h.update(b)
    return h.hexdigest()

def unpack_ids(value): return value['input_ids'] if isinstance(value,Mapping) else value

def encode_pair(tok,row):
    # No se admite que texto ordinario se interprete como control de plantilla.
    for text in (row['prompt'],row['chosen'],row['rejected']):
        if not isinstance(text,str) or not text.strip(): raise ValueError('Campo vacío')
        if any(s and s in text for s in tok.all_special_tokens): raise ValueError('Grafía de control en contenido')
    messages=[{'role':'user','content':row['prompt']}]
    prefix=unpack_ids(tok.apply_chat_template(messages,tokenize=True,add_generation_prompt=True))
    eos=tok.convert_tokens_to_ids('<|im_end|>')
    if eos in (None,tok.unk_token_id): raise ValueError('Falta delimitador final')
    output=[]
    for answer in (row['chosen'],row['rejected']):
        full=unpack_ids(tok.apply_chat_template(messages+[{'role':'assistant','content':answer}],
                                               tokenize=True,add_generation_prompt=False))
        if full[:len(prefix)]!=prefix: raise ValueError('La frontera de la plantilla no es composicional')
        try: end=full.index(eos,len(prefix))
        except ValueError as exc: raise ValueError('La respuesta carece de EOS') from exc
        tail=full[end+1:]
        if tail!=tok.encode('\n',add_special_tokens=False): raise ValueError('Sufijo de plantilla inesperado')
        ids=full[:end+1]
        if len(ids)>MAX_CONTEXT or end==len(prefix): raise ValueError('Respuesta vacía o fuera de contexto')
        output.append({'ids':ids,'start':len(prefix),'response_tokens':len(ids)-len(prefix)})
    return output[0],output[1]

def sequence_logp(model,ids,start):
    if not 1<=start<len(ids): raise ValueError('Frontera de respuesta inválida')
    x=torch.tensor([ids],dtype=torch.long,device='cuda')
    logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,start-1:-1].float()
    target=x[0,start:]
    return logits.log_softmax(-1).gather(1,target[:,None]).sum()

def dpo_loss(policy_chosen,policy_rejected,ref_chosen,ref_rejected,beta):
    return F.softplus(-beta*((policy_chosen-ref_chosen)-(policy_rejected-ref_rejected)))

def write_json(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
def hashes(path): return {p.name:file_hash(p) for p in sorted(Path(path).glob('*.safetensors'))}
def source():
    if LOCAL:
        with open(LOCAL,encoding='utf-8') as f:
            for line in f:
                row=json.loads(line)
                if row.get('split')=='train_prefs': yield row
    else:
        if OFFLINE: raise ValueError('Fija ORYON_REWARD_JSONL para trabajar sin red')
        yield from load_dataset(DATA,split='train_prefs',revision=DATA_REV,streaming=True)

def prompts(tok):
    previous=json.loads((REWARD/'reward-report.json').read_text(encoding='utf-8'))
    test=[]; seen=set()
    with (REWARD/'test-prompts.jsonl').open(encoding='utf-8') as f:
        for line in f:
            row=json.loads(line); key=sha(normal(row['prompt']))
            if row['prompt_id']!=key or key not in previous['test_prompt_hashes'] or row['split']!='test_prefs':
                raise ValueError('El test no coincide con el informe reward')
            if key in previous['train_prompt_hashes'] or key in previous['validation_prompt_hashes']:
                raise ValueError('El test coincide con entrenamiento o validación del evaluador')
            prefix=unpack_ids(tok.apply_chat_template([{'role':'user','content':row['prompt']}],tokenize=True,add_generation_prompt=True))
            if len(prefix)+MAX_NEW>MAX_CONTEXT: continue
            if key not in seen:
                seen.add(key); test.append({'prompt':row['prompt'],'prompt_hash':key})
            if len(test)==N_TEST: break
    if len(test)!=N_TEST: raise ValueError('Faltan prompts test del reward model')
    blocked=set(previous['test_prompt_hashes']); train=[]; val=[]; seen=set()
    for row in source():
        chosen=row.get('chosen')
        if not isinstance(chosen,list) or len(chosen)!=2 or not isinstance(chosen[0],dict): continue
        q=chosen[0].get('content')
        if not isinstance(q,str) or not q.strip() or chosen[0].get('role')!='user': continue
        if any(s and s in q for s in tok.all_special_tokens): continue
        key=sha(normal(q))
        if key in blocked or key in seen: continue
        prefix=unpack_ids(tok.apply_chat_template([{'role':'user','content':q}],tokenize=True,add_generation_prompt=True))
        if len(prefix)+MAX_NEW>MAX_CONTEXT: continue
        seen.add(key); group=val if int(key[:8],16)%10==0 else train
        if len(group)<(N_VAL if group is val else N_TRAIN): group.append({'prompt':q,'prompt_hash':key})
        if len(train)==N_TRAIN and len(val)==N_VAL: break
    if len(train)!=N_TRAIN or len(val)!=N_VAL: raise ValueError('No hay suficientes prompts distintos')
    assert not ({r['prompt_hash'] for r in train}&{r['prompt_hash'] for r in val})
    assert not ({r['prompt_hash'] for r in train+val}&blocked)
    return train,val,test

def policy(path, trainable=False):
    base=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=POLICY_DTYPE,
                                              local_files_only=OFFLINE).to('cuda')
    base.config.use_cache=False
    return PeftModel.from_pretrained(base,path,is_trainable=trainable).eval()

def sample(model,tok,row,seed):
    prefix=unpack_ids(tok.apply_chat_template([{'role':'user','content':row['prompt']}],tokenize=True,add_generation_prompt=True))
    if len(prefix)+MAX_NEW>MAX_CONTEXT: raise ValueError('El prompt no deja espacio al horizonte')
    end=tok.convert_tokens_to_ids('<|im_end|>'); other=tok.convert_tokens_to_ids('<|endoftext|>')
    generator=torch.Generator(device='cuda').manual_seed(seed)
    tokens=[]
    with torch.no_grad():
        for _ in range(MAX_NEW):
            logits=model(input_ids=torch.tensor([prefix+tokens],device='cuda'),use_cache=False).logits[0,-1].float()
            token=int(torch.multinomial(logits.softmax(-1),1,generator=generator).item()); tokens.append(token)
            if token in (end,other): break
    raw=tok.decode(tokens[:-1] if tokens[-1] in (end,other) else tokens,skip_special_tokens=False,clean_up_tokenization_spaces=False)
    return {'tokens':tokens,'text':raw,'ended':tokens[-1]==end,'seed':seed}

def valid_train_sample(tok,row,sample):
    eos=tok.convert_tokens_to_ids('<|im_end|>')
    if not sample['ended'] or not sample['text'].strip() or any(t in tok.all_special_ids for t in sample['tokens'][:-1]): return False
    candidate={'prompt':row['prompt'],'chosen':sample['text'],'rejected':sample['text']}
    try: enc,_=encode_pair(tok,candidate)
    except ValueError: return False
    return enc['ids'][enc['start']:]==sample['tokens'] and sample['tokens'][-1]==eos

def generate_round(path,tok,train,round_index):
    model=policy(path); candidates=[]; attempts=0; generated_tokens=0
    for row in train:
        options=[]
        for attempt in range(MAX_ATTEMPTS):
            seed=(SEED+round_index*100000+int(row['prompt_hash'][:16],16)+attempt)%(2**63-1)
            result=sample(model,tok,row,seed); attempts+=1; generated_tokens+=len(result['tokens'])
            if not valid_train_sample(tok,row,result) or any(result['tokens']==o['tokens'] for o in options): continue
            options.append(result)
            if len(options)==2: break
        if len(options)==2: candidates.append({**row,'samples':options})
    del model; gc.collect(); torch.cuda.empty_cache()
    return candidates,{'attempts':attempts,'generated_tokens':generated_tokens,
                       'requested_train_prompts':len(train),'pairs_with_two_valid_samples':len(candidates)}

def generate_eval(path,tok,test):
    model=policy(path); rows=[]
    for row in test:
        seed=(SEED+900000+int(row['prompt_hash'][:16],16))%(2**63-1)
        rows.append({**row,'sample':sample(model,tok,row,seed)})
    del model; gc.collect(); torch.cuda.empty_cache()
    return rows

def judge_pairs(rows):
    import bitsandbytes as bnb
    tok=AutoTokenizer.from_pretrained(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE)
    ids=[tok.encode(c,add_special_tokens=False) for c in ('A','B')]
    if any(len(x)!=1 for x in ids) or ids[0]==ids[1]: raise ValueError('A y B deben ser tokens individuales distintos')
    quant=BitsAndBytesConfig(load_in_4bit=True,bnb_4bit_quant_type='nf4',
                             bnb_4bit_use_double_quant=True,bnb_4bit_compute_dtype=torch.bfloat16)
    model=AutoModelForCausalLM.from_pretrained(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE,
               quantization_config=quant,dtype=torch.bfloat16,device_map={'':0}).eval()
    layers=[m for m in model.modules() if isinstance(m,bnb.nn.Linear4bit)]
    if not layers or any(m.weight.quant_state is None or m.weight.quant_state.quant_type!='nf4'
                         or not m.weight.quant_state.nested for m in layers):
        raise ValueError('El juez no está cuantizado con NF4 y doble cuantización')
    snap=Path(snapshot_download(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
    weight_hashes=hashes(snap)
    if not weight_hashes: raise ValueError('No se encontraron pesos del juez')
    labelled=[]; unavailable=defaultdict(int); calls=0; judge_tokens=0; ties=0
    with torch.no_grad():
        for row in rows:
            a,b=row['samples']; margins=[]
            for first,second in ((a,b),(b,a)):
                prompt=('Choose the better response to the user request. Reply with A or B only.\nRequest: '
                        +row['prompt']+'\nAnswer A:\n'+first['text']+'\nAnswer B:\n'+second['text'])
                x=unpack_ids(tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=True,add_generation_prompt=True))
                if len(x)>1024: break
                logits=model(input_ids=torch.tensor([x],device='cuda'),use_cache=False).logits[0,-1].float()
                margins.append(float(logits[ids[0][0]]-logits[ids[1][0]])); calls+=1; judge_tokens+=len(x)
            if len(margins)!=2: unavailable['contexto del juez']+=1; continue
            combined=(margins[0]-margins[1])/2
            if not math.isfinite(combined): raise ValueError('Juicio no finito')
            if combined==0: ties+=1; continue
            chosen,rejected=(a,b) if combined>0 else (b,a)
            labelled.append({'prompt':row['prompt'],'prompt_hash':row['prompt_hash'],
                             'chosen':chosen['text'],'rejected':rejected['text'],
                             'chosen_tokens':chosen['tokens'],'rejected_tokens':rejected['tokens'],
                             'logits_ab':margins[0],'logits_ba':margins[1]})
    layer_count=len(layers)
    del layers,model,tok; gc.collect(); torch.cuda.empty_cache()
    return labelled,{'calls':calls,'input_tokens':judge_tokens,'ties':ties,'unscored':dict(unavailable),'nf4_layers':layer_count,
                     'weights_sha256':weight_hashes,'id':JUDGE,'revision':JUDGE_REV}

def train_round(path, tok, rows, round_index):
    if not rows: raise ValueError('Sin pares válidos, no se puede entrenar la ronda')
    model=policy(path,trainable=True)
    named=[(n,p) for n,p in model.named_parameters() if p.requires_grad]
    if not named or any('lora_' not in n for n,_ in named): raise ValueError('Solo LoRA debe ser entrenable')
    for row in rows:
        a,b=encode_pair(tok,row)
        if a['ids'][a['start']:]!=row['chosen_tokens'] or b['ids'][b['start']:]!=row['rejected_tokens']:
            raise ValueError('La respuesta tokenizada no coincide con la muestra')
        row['chosen_enc'],row['rejected_enc']=a,b
        with torch.no_grad(),model.disable_adapter():
            row['ref_chosen']=float(sequence_logp(model,a['ids'],a['start']))
            row['ref_rejected']=float(sequence_logp(model,b['ids'],b['start']))
    def reference_probe():
        a=rows[0]['chosen_enc']; x=torch.tensor([a['ids']],device='cuda')
        with torch.no_grad(),model.disable_adapter():
            logits=model(input_ids=x,use_cache=False).logits[0,a['start']-1:-1].float()
            return logits.log_softmax(-1).cpu()
    before=reference_probe(); optimizer=torch.optim.AdamW([p for _,p in named],lr=1e-5)
    log=[]; processed=0; supervised=0
    for step in range(STEPS_PER_ROUND):
        row=rows[step%len(rows)]; a,b=row['chosen_enc'],row['rejected_enc']
        optimizer.zero_grad(set_to_none=True)
        ca=sequence_logp(model,a['ids'],a['start']); cb=sequence_logp(model,b['ids'],b['start'])
        loss=dpo_loss(ca,cb,row['ref_chosen'],row['ref_rejected'],BETA)
        if not torch.isfinite(loss): raise ValueError('La pérdida DPO no es finita')
        loss.backward(); torch.nn.utils.clip_grad_norm_([p for _,p in named],1.); optimizer.step()
        processed+=len(a['ids'])+len(b['ids']); supervised+=a['response_tokens']+b['response_tokens']
        log.append(float(loss.detach()))
    after=reference_probe(); drift=float((after-before).abs().max())
    if not torch.allclose(after,before,atol=2e-5,rtol=2e-5): raise ValueError('La referencia base ha cambiado')
    output=OUT/f'checkpoint-{round_index}'
    model.save_pretrained(output,safe_serialization=True); tok.save_pretrained(output)
    adapter_hash=file_hash(output/'adapter_model.safetensors')
    del optimizer,model; gc.collect(); torch.cuda.empty_cache()
    return output,{'steps':STEPS_PER_ROUND,'processed_tokens':processed,'supervised_tokens':supervised,
                   'loss':log,'reference_max_logprob_change':drift,'adapter_sha256':adapter_hash}

def distinct2(rows):
    bigrams=[]
    for row in rows:
        words=re.findall(r'\w+',row['sample']['text'].casefold(),flags=re.UNICODE)
        bigrams.extend(zip(words,words[1:]))
    return len(set(bigrams))/len(bigrams) if bigrams else None

def evaluate_independent(base_rows, rows):
    meta=json.loads((REWARD/'reward-meta.json').read_text(encoding='utf-8'))
    if (file_hash(REWARD/meta['head_file'])!=meta['head_sha256'] or
        file_hash(REWARD/meta['adapter']/'adapter_model.safetensors')!=meta['adapter_sha256']):
        raise ValueError('Huellas del evaluador reward no coinciden')
    snap=Path(snapshot_download(meta['model'],revision=meta['revision'],local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
    if hashes(snap)!=meta['weights_sha256']: raise ValueError('Pesos del evaluador reward diferentes')
    tok=AutoTokenizer.from_pretrained(REWARD/meta['adapter'],local_files_only=True)
    base=AutoModel.from_pretrained(meta['model'],revision=meta['revision'],dtype=torch.float32,local_files_only=OFFLINE).to('cuda')
    model=PeftModel.from_pretrained(base,REWARD/meta['adapter']).eval()
    weight=load_file(str(REWARD/meta['head_file']),device='cpu')['weight'].to('cuda').float()
    calls=0
    def score(prompt,answer):
        nonlocal calls
        if any(s and s in prompt+answer for s in tok.all_special_tokens): raise ValueError('Grafía de control')
        ids=unpack_ids(tok.apply_chat_template([{'role':'user','content':prompt},{'role':'assistant','content':answer}],
                                               tokenize=True,add_generation_prompt=False))
        if len(ids)>meta['max_context']: raise ValueError('Respuesta fuera de contexto del evaluador')
        x=torch.tensor([ids],device='cuda')
        calls+=1
        h=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False,return_dict=True).last_hidden_state[0,-1].float()
        value=float((weight@h).item())
        if not math.isfinite(value): raise ValueError('Puntuación no finita')
        return value
    if [x['prompt_hash'] for x in base_rows]!=[x['prompt_hash'] for x in rows]: raise ValueError('Prompts de evaluación distintos')
    valid=[]; skipped=defaultdict(int)
    with torch.no_grad():
        for base_row,row in zip(base_rows,rows):
            try:
                a=score(row['prompt'],base_row['sample']['text'])
                b=score(row['prompt'],row['sample']['text'])
            except ValueError as exc:
                skipped[str(exc)]+=1; continue
            delta=b-a; lengths=len(row['sample']['tokens'])-len(base_row['sample']['tokens'])
            valid.append({'prompt_hash':row['prompt_hash'],'reference_score':a,'current_score':b,
                          'margin':delta,'token_length_difference':lengths})
    wins=sum(1. if r['margin']>0 else .5 if r['margin']==0 else 0. for r in valid)
    length=np.asarray([x['token_length_difference'] for x in valid],float)
    margins=np.asarray([x['margin'] for x in valid],float)
    corr=float(np.corrcoef(length,margins)[0,1]) if len(valid)>1 and length.std()>0 and margins.std()>0 else None
    report={'win_rate':wins/len(valid) if valid else None,'scored_pairs':len(valid),'requested_pairs':len(rows),
            'unscored':dict(skipped),'judge_calls':calls,'length_margin_pearson':corr,'pairs':valid,
            'evaluator':{'model':meta['model'],'revision':meta['revision'],'adapter_sha256':meta['adapter_sha256'],
                         'head_sha256':meta['head_sha256']}}
    del model,base,weight,tok; gc.collect(); torch.cuda.empty_cache()
    return report

def round_metrics(round_index, base_rows, eval_rows):
    evaluation=evaluate_independent(base_rows,eval_rows)
    return {'round':round_index,'win_rate':evaluation['win_rate'],
            'win_rate_denominator':evaluation['scored_pairs'],
            'requested_evaluations':evaluation['requested_pairs'],
            'mean_generated_tokens':sum(len(r['sample']['tokens']) for r in eval_rows)/len(eval_rows),
            'distinct2':distinct2(eval_rows),'length_margin_pearson':evaluation['length_margin_pearson'],
            'evaluator':evaluation,'samples':eval_rows}

def main():
    if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():
        raise RuntimeError('Se necesita CUDA con bfloat16 para el juez NF4')
    try: import bitsandbytes
    except ImportError as exc: raise RuntimeError('Instala bitsandbytes compatible con CUDA') from exc
    OUT.mkdir(parents=True,exist_ok=True)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    initial=DPO/'checkpoint-0'; initial_manifest=json.loads((initial/'manifest.json').read_text(encoding='utf-8'))
    if (initial_manifest['model']!=MODEL or initial_manifest['revision']!=REV or initial_manifest['beta']!=BETA
            or initial_manifest['adapter_sha256']!=file_hash(initial/'adapter_model.safetensors')):
        raise ValueError('Checkpoint inicial DPO incompatible')
    snap=Path(snapshot_download(MODEL,revision=REV,local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
    if hashes(snap)!=initial_manifest['base_weights_sha256']: raise ValueError('Pesos de la política distintos')
    tok=AutoTokenizer.from_pretrained(initial,local_files_only=True)
    original_tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
    if (tok.get_vocab()!=original_tok.get_vocab() or tok.special_tokens_map!=original_tok.special_tokens_map
            or tok.chat_template!=original_tok.chat_template or not tok.is_fast or not original_tok.is_fast
            or tok.backend_tokenizer.to_str()!=original_tok.backend_tokenizer.to_str()):
        raise ValueError('Tokenizador del checkpoint distinto del modelo original')
    del original_tok
    train,val,test=prompts(tok)
    initial_eval=generate_eval(initial,tok,test)
    first=round_metrics(0,initial_eval,initial_eval)
    first['eval_generated_tokens']=sum(len(x['sample']['tokens']) for x in initial_eval)
    data={'id':'JSONL local, procedencia no verificada' if LOCAL else DATA,
          'revision':None if LOCAL else DATA_REV,'sha256':file_hash(LOCAL) if LOCAL else None}
    report={'model':MODEL,'revision':REV,'quick':QUICK,'policy_dtype':str(POLICY_DTYPE),'seed':SEED,'beta':BETA,'data':data,
            'initial_checkpoint_sha256':initial_manifest['adapter_sha256'],
            'splits':{'train':[r['prompt_hash'] for r in train], 'validation':[r['prompt_hash'] for r in val],
                      'test':[r['prompt_hash'] for r in test]},
            'configuration':{'rounds':ROUNDS,'steps_per_round':STEPS_PER_ROUND,'max_new_tokens':MAX_NEW,
                             'attempts_per_prompt':MAX_ATTEMPTS,'temperature':1,'top_k':None,'top_p':None,
                             'reference':'base original con adaptador desactivado','evaluator':'reward model l18'},
            'rounds':[first], 'status':'incompleto',
            'limitations':f'El juez {JUDGE} y el evaluador RM son modelos, no verdad humana. Una semilla y pocos prompts no prueban tendencias ni causalidad por longitud.'}
    output=OUT/'iterative-report.json'; write_json(output,report)
    current=initial
    for r in range(1,ROUNDS+1):
        candidates,generation=generate_round(current,tok,train,r)
        write_json(OUT/f'round-{r}-candidates.json',{'rows':candidates,'generation':generation})
        if not candidates: raise ValueError('La ronda no obtuvo dos respuestas válidas en ningún prompt')
        labelled,judging=judge_pairs(candidates)
        write_json(OUT/f'round-{r}-preferences.json',{'pairs':labelled,'judging':judging})
        if not labelled: raise ValueError('El juez no produjo pares válidos para la ronda')
        current,training=train_round(current,tok,labelled,r)
        eval_rows=generate_eval(current,tok,test)
        row=round_metrics(r,initial_eval,eval_rows)
        row.update({'generation':generation,'judging':judging,'training':training,'labelled_pairs':len(labelled),
                    'eval_generated_tokens':sum(len(x['sample']['tokens']) for x in eval_rows)})
        report['rounds'].append(row)
        if r==ROUNDS: report['status']='completo'
        write_json(output,report)
        print('Ronda',r,'win-rate',row['win_rate'],'pares evaluados',row['win_rate_denominator'],flush=True)

if __name__=='__main__': main()
