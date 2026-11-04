"""DPO dentro de política: pares generados, juez y contraste real con TRL."""
import gc, hashlib, json, math, os, random
from collections import defaultdict
from collections.abc import Mapping
from pathlib import Path
from types import SimpleNamespace
import numpy as np
import torch
from datasets import load_dataset
from huggingface_hub import snapshot_download
from peft import PeftModel
from safetensors.torch import load_file
from torch.nn import functional as F
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
LOCAL = os.getenv('ORYON_REWARD_JSONL', '')
REWARD = Path(os.getenv('ORYON_REWARD_DIR', './oryon-reward'))
BASELINE = Path(os.getenv('ORYON_DPO_DIR', './oryon-dpo'))
OUT = Path(os.getenv('ORYON_ONPOLICY_DIR', './oryon-onpolicy'))
MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REV = '7ae557604adf67be50417f59c2c2f167def9a775'
DATA = 'HuggingFaceH4/ultrafeedback_binarized'
DATA_REV = '3949bf5f8c17c394422ccfab0c31ea9c20bdeb85'
SEED = 2020
BETA = float(os.getenv('ORYON_DPO_BETA', '.1'))
if not math.isfinite(BETA) or BETA <= 0: raise ValueError('ORYON_DPO_BETA debe ser finito y positivo')
MAX_CONTEXT = 384
N_TRAIN, N_VAL, N_TEST = (8, 2, 2) if QUICK else (512, 64, 64)
UPDATES = 2 if QUICK else 512
MAX_NEW = 24 if QUICK else 128
MAX_ATTEMPTS = 12 if QUICK else 24
torch.set_num_threads(1)

# Copiadas de la celda DPO anterior: misma plantilla, máscara y referencia.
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

def raw_pairs():
    if LOCAL:
        with open(LOCAL,encoding='utf-8') as f:
            for line in f:
                row=json.loads(line)
                if row.get('split')=='train_prefs': yield row
    else:
        if OFFLINE: raise ValueError('Modo sin red: fija ORYON_REWARD_JSONL')
        yield from load_dataset(DATA,split='train_prefs',revision=DATA_REV,streaming=True)

def parse(row):
    a,b=row.get('chosen'),row.get('rejected')
    if not isinstance(a,list) or not isinstance(b,list) or len(a)!=2 or len(b)!=2: raise ValueError('Par inválido')
    if not all(isinstance(m,dict) for m in a+b): raise ValueError('Mensaje inválido')
    if [m.get('role') for m in a]!=['user','assistant'] or [m.get('role') for m in b]!=['user','assistant']:
        raise ValueError('Roles inválidos')
    q,c,r=a[0].get('content'),a[1].get('content'),b[1].get('content')
    if not all(isinstance(t,str) and t.strip() for t in (q,c,r)) or q!=b[0].get('content') or c==r:
        raise ValueError('Texto o prompt inválido')
    sw,sl=row.get('score_chosen'),row.get('score_rejected')
    if not isinstance(sw,(int,float)) or not isinstance(sl,(int,float)) or not math.isfinite(sw) or not math.isfinite(sl) or sw<=sl:
        raise ValueError('Puntuaciones ausentes, empatadas o inconsistentes')
    return {'prompt':q,'chosen':c,'rejected':r,'prompt_hash':sha(normal(q))}

def collect_pairs(tok,reward_report):
    # Test solo de prompts no vistos en entrenamiento ni validación del RM previo.
    denied=set(reward_report['train_prompt_hashes'])|set(reward_report['validation_prompt_hashes'])
    allowed=set(reward_report['test_prompt_hashes']); test=[]; seen=set()
    for item in reward_report['test']:
        row={k:item[k] for k in ('prompt','chosen','rejected','prompt_hash')}
        key=sha(normal(row['prompt']))
        if key!=row['prompt_hash'] or key not in allowed or key in denied: raise ValueError('Test RM incoherente')
        if key in seen: continue
        try: c,r=encode_pair(tok,row)
        except ValueError: continue
        row.update({'chosen_enc':c,'rejected_enc':r}); test.append(row); seen.add(key)
        if len(test)==N_TEST: break
    if len(test)<N_TEST: raise ValueError('Faltan prompts test separados del RM')
    # Excluir todos los prompts test RM, no solo los seleccionados para DPO.
    blocked=allowed; train=[]; val=[]; seen=set()
    for raw in raw_pairs():
        try: row=parse(raw); c,r=encode_pair(tok,row)
        except (ValueError,AttributeError,KeyError): continue
        key=row['prompt_hash']
        if key in blocked or key in seen: continue
        seen.add(key); row.update({'chosen_enc':c,'rejected_enc':r})
        bucket=val if int(key[:8],16)%10==0 else train
        cap=N_VAL if bucket is val else N_TRAIN
        if len(bucket)<cap: bucket.append(row)
        if len(train)==N_TRAIN and len(val)==N_VAL: break
    if len(train)!=N_TRAIN or len(val)!=N_VAL: raise ValueError('Faltan pares train o validación')
    return train,val,test

def reference_scores(model,rows):
    with torch.no_grad(),model.disable_adapter():
        for row in rows:
            c,r=row['chosen_enc'],row['rejected_enc']
            row['ref_chosen']=float(sequence_logp(model,c['ids'],c['start']))
            row['ref_rejected']=float(sequence_logp(model,r['ids'],r['start']))
            if not math.isfinite(row['ref_chosen']+row['ref_rejected']): raise ValueError('Referencia no finita')

def evaluate(model,rows):
    measures=[]
    with torch.no_grad():
        for row in rows:
            c,r=row['chosen_enc'],row['rejected_enc']
            pc=float(sequence_logp(model,c['ids'],c['start'])); pr=float(sequence_logp(model,r['ids'],r['start']))
            implicit_c=BETA*(pc-row['ref_chosen']); implicit_r=BETA*(pr-row['ref_rejected'])
            margin=implicit_c-implicit_r
            measures.append({'prompt_hash':row['prompt_hash'],'chosen_logp':pc,'rejected_logp':pr,'margin':margin,
                             'chosen_implicit_reward':implicit_c,'rejected_implicit_reward':implicit_r,
                             'chosen_length':c['response_tokens'],'rejected_length':r['response_tokens'],
                             'loss':float(np.logaddexp(0.,-margin))})
    acc=sum(1 if x['margin']>0 else .5 if x['margin']==0 else 0 for x in measures)/len(measures)
    return {'pairs':len(measures),'accuracy_with_ties_half':acc,
            'mean_chosen_logp':sum(x['chosen_logp'] for x in measures)/len(measures),
            'mean_rejected_logp':sum(x['rejected_logp'] for x in measures)/len(measures),
            'mean_chosen_implicit_reward':sum(x['chosen_implicit_reward'] for x in measures)/len(measures),
            'mean_rejected_implicit_reward':sum(x['rejected_implicit_reward'] for x in measures)/len(measures),
            'mean_margin':sum(x['margin'] for x in measures)/len(measures),
            'mean_chosen_length':sum(x['chosen_length'] for x in measures)/len(measures),
            'mean_rejected_length':sum(x['rejected_length'] for x in measures)/len(measures),
            'mean_loss':sum(x['loss'] for x in measures)/len(measures),'rows':measures}

def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')

def hashes(path): return {p.name:file_hash(p) for p in sorted(Path(path).glob('*.safetensors'))}

def candidate(model, tok, prompt, generator):
    prefix = unpack_ids(tok.apply_chat_template([{'role':'user','content':prompt}], tokenize=True,
                                                 add_generation_prompt=True))
    if len(prefix)+MAX_NEW > MAX_CONTEXT: raise ValueError('El prompt no deja sitio al horizonte de generación')
    eos = tok.convert_tokens_to_ids('<|im_end|>')
    end_text = tok.convert_tokens_to_ids('<|endoftext|>')
    tokens=[]
    with torch.inference_mode():
        for _ in range(MAX_NEW):
            x = torch.tensor([prefix+tokens],device='cuda')
            logits = model(input_ids=x,use_cache=False).logits[0,-1].float()
            action = int(torch.multinomial(logits.softmax(-1),1,generator=generator).item())
            tokens.append(action)
            if action in (eos, end_text): break
    # La máscara compartida incluye im_end; los truncados o endoftext no se reparan.
    if tokens[-1] != eos or any(t in tok.all_special_ids for t in tokens[:-1]): return None,len(tokens)
    answer = tok.decode(tokens[:-1],skip_special_tokens=False,clean_up_tokenization_spaces=False)
    if not answer.strip(): return None,len(tokens)
    row={'prompt':prompt,'chosen':answer,'rejected':answer,'prompt_hash':sha(normal(prompt))}
    try: encoded,_ = encode_pair(tok,row)
    except ValueError: return None,len(tokens)
    if encoded['ids'][encoded['start']:] != tokens: return None,len(tokens)
    return {'text':answer,'tokens':tokens},len(tokens)

def sample_pairs(model, tok, rows):
    result=[]; rejected=0; attempts=0; generation_tokens=0; context_skips=0
    model.eval()
    for row in rows:
        prompt_seed=(SEED+17+int(row['prompt_hash'][:16],16))%(2**63-1)
        generator=torch.Generator(device='cuda').manual_seed(prompt_seed)
        samples=[]
        prefix=unpack_ids(tok.apply_chat_template([{'role':'user','content':row['prompt']}],tokenize=True,add_generation_prompt=True))
        if len(prefix)+MAX_NEW>MAX_CONTEXT:
            context_skips+=1; continue
        for _ in range(MAX_ATTEMPTS):
            item,token_count=candidate(model,tok,row['prompt'],generator)
            attempts+=1; generation_tokens+=token_count
            if item is None or any(item['tokens']==x['tokens'] for x in samples):
                rejected+=1; continue
            samples.append(item)
            if len(samples)==2: break
        if len(samples)==2:
            result.append({'prompt':row['prompt'],'prompt_hash':row['prompt_hash'],
                           'generation_seed':prompt_seed,'samples':samples})
    return result,{'rejected_candidates':rejected,'attempts':attempts,'generated_tokens':generation_tokens,
                   'prompt_context_skips':context_skips,
                   'seed_rule':'(2020+17+int(prompt_hash[:16],16)) % (2**63-1)'}

def label_pairs(rows):
    meta=json.loads((REWARD/'reward-meta.json').read_text(encoding='utf-8'))
    if file_hash(REWARD/meta['head_file']) != meta['head_sha256'] or file_hash(REWARD/meta['adapter']/'adapter_model.safetensors') != meta['adapter_sha256']:
        raise ValueError('Las huellas del reward model no coinciden')
    snapshot=Path(snapshot_download(meta['model'],revision=meta['revision'],local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
    if hashes(snapshot)!=meta['weights_sha256']: raise ValueError('Pesos base del juez no coinciden')
    tok=AutoTokenizer.from_pretrained(REWARD/meta['adapter'],local_files_only=True)
    base=AutoModel.from_pretrained(meta['model'],revision=meta['revision'],dtype=torch.float32,
                                   local_files_only=OFFLINE).to('cuda')
    model=PeftModel.from_pretrained(base,REWARD/meta['adapter']).eval()
    weight=load_file(str(REWARD/meta['head_file']),device='cpu')['weight'].to('cuda').float()
    judge_calls=0
    def score(prompt,answer):
        nonlocal judge_calls
        if any(s and s in prompt+answer for s in tok.all_special_tokens): raise ValueError('Grafía de control en texto')
        ids=unpack_ids(tok.apply_chat_template([{'role':'user','content':prompt},{'role':'assistant','content':answer}],
                                              tokenize=True,add_generation_prompt=False))
        if len(ids)>meta['max_context']: raise ValueError('Respuesta fuera del contexto del juez')
        x=torch.tensor([ids],device='cuda')
        judge_calls+=1
        h=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False,return_dict=True).last_hidden_state[0,-1].float()
        value=float((weight@h).item())
        if not math.isfinite(value): raise ValueError('Recompensa no finita')
        return value
    labelled=[]; ties=0; unavailable=defaultdict(int)
    with torch.inference_mode():
        for row in rows:
            a,b=row['samples']
            try: sa,sb=score(row['prompt'],a['text']),score(row['prompt'],b['text'])
            except ValueError as exc:
                unavailable[str(exc)]+=1; continue
            if sa==sb: ties+=1; continue
            chosen,rejected=(a,b) if sa>sb else (b,a)
            labelled.append({'prompt':row['prompt'],'prompt_hash':row['prompt_hash'],
                             'chosen':chosen['text'],'rejected':rejected['text'],
                             'chosen_tokens':chosen['tokens'],'rejected_tokens':rejected['tokens'],
                             'judge_chosen':max(sa,sb),'judge_rejected':min(sa,sb)})
    del model,base,weight,tok; gc.collect(); torch.cuda.empty_cache()
    return labelled,{'ties':ties,'unscored_by_reason':dict(unavailable),'judge_forward_calls':judge_calls}, {'model':meta['model'],'revision':meta['revision'],
                          'adapter_sha256':meta['adapter_sha256'],'head_sha256':meta['head_sha256'],
                          'weights_sha256':meta['weights_sha256']}

def compare_trl(model, tok, row):
    # Se invoca el método real de TRL 1.17.1; el adaptador expone su API de logits fusionados.
    import trl
    from trl import DPOTrainer
    if trl.__version__ != '1.17.1': raise RuntimeError('Este contraste requiere TRL 1.17.1')
    a,b=row['chosen_enc'],row['rejected_enc']
    maxlen=max(len(a['ids']),len(b['ids']))
    pad=tok.pad_token_id if tok.pad_token_id is not None else 0
    data=[]; attention=[]; mask=[]
    for v in (a,b):
        n=len(v['ids']); data.append(v['ids']+[pad]*(maxlen-n))
        attention.append([1]*n+[0]*(maxlen-n))
        mask.append([0]*v['start']+[1]*(n-v['start'])+[0]*(maxlen-n))
    inputs={'input_ids':torch.tensor(data,device='cuda'), 'attention_mask':torch.tensor(attention,device='cuda'),
            'completion_mask':torch.tensor(mask,device='cuda'),
            'ref_chosen_logps':torch.tensor([row['ref_chosen']],device='cuda'),
            'ref_rejected_logps':torch.tensor([row['ref_rejected']],device='cuda')}
    class ForwardAdapter:
        training=False
        def __call__(self,input_ids,attention_mask,labels,use_cache,fused_lm_head):
            logits=model(input_ids=input_ids,attention_mask=attention_mask,use_cache=False).logits[:,:-1].float()
            target=labels[:,1:]; valid=target.ne(-100); safe=target.masked_fill(~valid,0)
            lp=logits.log_softmax(-1); picked=lp.gather(-1,safe.unsqueeze(-1)).squeeze(-1)*valid
            entropy=-(lp.exp()*lp).sum(-1)
            return SimpleNamespace(log_probs=picked,entropy=entropy,mean_logits=logits.mean(-1),is_top1=logits.argmax(-1).eq(safe))
    wrapped=ForwardAdapter()
    accelerator=SimpleNamespace(device=torch.device('cuda'),gather=lambda x:x,gather_for_metrics=lambda x:x)
    state=SimpleNamespace(model=wrapped,accelerator=accelerator,aux_loss_enabled=False,ld_alpha=None,
                          precompute_ref_logps=True,f_divergence_type='reverse_kl',loss_types=['sigmoid'],
                          loss_weights=[1.],beta=BETA,use_weighting=False,
                          _metrics=defaultdict(lambda:defaultdict(list)),_total_train_tokens=0,_tp_size=1)
    actual=DPOTrainer._compute_loss(state,wrapped,inputs,False)
    pc=sequence_logp(model,a['ids'],a['start']); pr=sequence_logp(model,b['ids'],b['start'])
    ours=dpo_loss(pc,pr,torch.tensor(row['ref_chosen'],device='cuda'),
                  torch.tensor(row['ref_rejected'],device='cuda'),BETA)
    if not torch.allclose(actual,ours,atol=2e-4,rtol=2e-4): raise ValueError('La pérdida de TRL no coincide')
    name,parameter=next((n,p) for n,p in model.named_parameters() if p.requires_grad and 'lora_B' in n)
    gt,=torch.autograd.grad(actual,parameter); go,=torch.autograd.grad(ours,parameter)
    if not torch.allclose(gt,go,atol=2e-5,rtol=5e-4): raise ValueError('El gradiente de TRL no coincide')
    return {'trl_version':trl.__version__,'loss_ours':float(ours.detach()),'loss_trl':float(actual.detach()),
            'gradient_parameter':name,'max_gradient_abs_difference':float((gt-go).abs().max())}

def main():
    if not torch.cuda.is_available(): raise RuntimeError('El laboratorio requiere CUDA')
    try:
        import trl
    except ImportError as exc: raise RuntimeError('Instala TRL 1.17.1 para el contraste real') from exc
    if trl.__version__!='1.17.1': raise RuntimeError('Este contraste requiere TRL 1.17.1')
    OUT.mkdir(parents=True,exist_ok=True)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    baseline=json.loads((BASELINE/'dpo-report.json').read_text(encoding='utf-8'))
    if baseline['model']!=MODEL or baseline['revision']!=REV or baseline['quick']!=QUICK or baseline['beta']!=BETA:
        raise ValueError('La rama off-policy no comparte modelo, modo y beta')
    first=BASELINE/'checkpoint-0'
    manifest=json.loads((first/'manifest.json').read_text(encoding='utf-8'))
    if manifest['adapter_sha256']!=file_hash(first/'adapter_model.safetensors'):
        raise ValueError('La huella del checkpoint inicial no coincide')
    if manifest['reference_scores_sha256']!=file_hash(BASELINE/'reference-scores.json'):
        raise ValueError('La huella de la referencia no coincide')
    snap=Path(snapshot_download(MODEL,revision=REV,local_files_only=OFFLINE,
                                allow_patterns=['*.safetensors','tokenizer.json','tokenizer_config.json']))
    if hashes(snap)!=baseline['base_weights_sha256']: raise ValueError('Pesos base distintos a la rama off-policy')
    token_hashes={name:file_hash(snap/name) for name in ('tokenizer.json','tokenizer_config.json')}
    if token_hashes!=baseline['tokenizer_sha256']: raise ValueError('Tokenizador distinto a la rama off-policy')
    tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
    prior=json.loads((REWARD/'reward-report.json').read_text(encoding='utf-8'))
    train,val,test=collect_pairs(tok,prior)
    for name,rows in [('train',train),('validation',val),('test',test)]:
        if [r['prompt_hash'] for r in rows] != baseline['split_prompt_hashes'][name]:
            raise ValueError('La selección de prompts difiere de la rama off-policy')
    base=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=torch.float32,
                                              local_files_only=OFFLINE).to('cuda')
    frozen=PeftModel.from_pretrained(base,first,is_trainable=False).eval()
    sampled,sampling=sample_pairs(frozen,tok,train)
    write_json(OUT/'sampled-pairs.json',{'rows':sampled,'sampling':sampling,
                                         'requested_prompts':len(train),'sampled_prompts':len(sampled)})
    del frozen,base; gc.collect(); torch.cuda.empty_cache()
    labelled,label_stats,reward_meta=label_pairs(sampled)
    write_json(OUT/'on-policy-pairs.json',{'pairs':labelled,'labeling':label_stats,'reward':reward_meta})
    if not labelled: raise ValueError('No hay pares válidos terminados en EOS y con preferencias distintas')
    for row in labelled:
        c,r=encode_pair(tok,row)
        if c['ids'][c['start']:]!=row['chosen_tokens'] or r['ids'][r['start']:]!=row['rejected_tokens']:
            raise ValueError('La codificación difiere de la muestra real')
        row['chosen_enc'],row['rejected_enc']=c,r
    base=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=torch.float32,
                                              local_files_only=OFFLINE).to('cuda')
    model=PeftModel.from_pretrained(base,first,is_trainable=True).eval()
    reference_scores(model,labelled+val+test)
    cached=json.loads((BASELINE/'reference-scores.json').read_text(encoding='utf-8'))
    for name,rows in [('validation',val),('test',test)]:
        if len(rows)!=len(cached[name]): raise ValueError('Tamaño diferente de referencia')
        for row,old in zip(rows,cached[name]):
            if row['prompt_hash']!=old['prompt_hash'] or sha(row['chosen'])!=old['chosen_sha256'] or sha(row['rejected'])!=old['rejected_sha256']:
                raise ValueError('Respuesta retenida diferente')
            for label in ('chosen','rejected'):
                digest=sha(json.dumps(row[label+'_enc']['ids'],separators=(',',':')))
                if (digest!=old[label+'_ids_sha256'] or row[label+'_enc']['start']!=old[label+'_start']
                        or not math.isclose(row['ref_'+label],old[label+'_logp'],abs_tol=2e-4,rel_tol=2e-4)):
                    raise ValueError('Máscara, tokens o referencia diferentes')
    check=compare_trl(model,tok,labelled[0])
    optimizer=torch.optim.AdamW([p for p in model.parameters() if p.requires_grad],lr=1e-5)
    history=[{'step':0,'validation':evaluate(model,val),'processed_tokens':0,'supervised_tokens':0}]
    processed=0; supervised=0
    for step in range(1,UPDATES+1):
        row=labelled[(step-1)%len(labelled)]; c,r=row['chosen_enc'],row['rejected_enc']
        optimizer.zero_grad(set_to_none=True)
        pc=sequence_logp(model,c['ids'],c['start']); pr=sequence_logp(model,r['ids'],r['start'])
        loss=dpo_loss(pc,pr,row['ref_chosen'],row['ref_rejected'],BETA)
        if not torch.isfinite(loss): raise ValueError('Pérdida DPO no finita')
        loss.backward(); torch.nn.utils.clip_grad_norm_([p for p in model.parameters() if p.requires_grad],1.); optimizer.step()
        processed+=len(c['ids'])+len(r['ids']); supervised+=c['response_tokens']+r['response_tokens']
        if step%(1 if QUICK else 64)==0 or step==UPDATES:
            model.save_pretrained(OUT/f'checkpoint-{step}',safe_serialization=True)
            history.append({'step':step,'training_loss':float(loss.detach()),'validation':evaluate(model,val),
                            'processed_tokens':processed,'supervised_tokens':supervised})
    result={'model':MODEL,'revision':REV,'beta':BETA,'quick':QUICK,'data_policy':'on-policy',
            'initial_adapter_sha256':manifest['adapter_sha256'],'reference':'base con adaptador desactivado',
            'source_off_policy_report_sha256':file_hash(BASELINE/'dpo-report.json'),
            'judge':reward_meta,'attempts_per_prompt':MAX_ATTEMPTS,'sampled_prompts':len(sampled),
            'sampling':sampling,'labeling':label_stats,'pairs':len(labelled),
            'same_validation_prompt_hashes':[r['prompt_hash'] for r in val],
            'history':history,'heldout':evaluate(model,test),'trl_check':check,
            'off_policy_budget':{'processed_tokens':baseline['history'][-1]['processed_tokens'],
                                 'supervised_tokens':baseline['history'][-1]['supervised_tokens'],
                                 'updates':baseline['training']['updates']},
            'limitations':'Diferentes respuestas y etiquetas, tokens y cómputo de generación/juez; las diferencias no aíslan el origen. La selección exige EOS natural e ida y vuelta exacta.'}
    write_json(OUT/'on-policy-report.json',result)
    print('Pares:',len(labelled),'TRL:',check,'presupuestos:',result['off_policy_budget'],history[-1],flush=True)
    del optimizer,model,base; gc.collect(); torch.cuda.empty_cache()

if __name__=='__main__': main()
