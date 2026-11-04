"""DPO por pares, referencia precalculada y evaluación con el RM de m20-l18."""
import gc
import hashlib
import json
import math
import os
import random
from collections.abc import Mapping
from pathlib import Path

import numpy as np
import torch
from datasets import load_dataset
from huggingface_hub import snapshot_download
from peft import LoraConfig, PeftModel, get_peft_model
from safetensors.torch import load_file
from torch.nn import functional as F
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

QUICK=os.getenv('ORYON_QUICK')=='1'
OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
LOCAL=os.getenv('ORYON_REWARD_JSONL','')
REWARD=Path(os.getenv('ORYON_REWARD_DIR','./oryon-reward'))
OUT=Path(os.getenv('ORYON_DPO_DIR','./oryon-dpo'))
MODEL='Qwen/Qwen2.5-0.5B-Instruct'
REV='7ae557604adf67be50417f59c2c2f167def9a775'
DATA='HuggingFaceH4/ultrafeedback_binarized'
DATA_REV='3949bf5f8c17c394422ccfab0c31ea9c20bdeb85'
SEED=2020; BETA=float(os.getenv('ORYON_DPO_BETA','0.1')); MAX_CONTEXT=384
if not math.isfinite(BETA) or BETA<=0: raise ValueError('ORYON_DPO_BETA debe ser finito y positivo')
N_TRAIN,N_VAL,N_TEST=(8,2,2) if QUICK else (512,64,64)
UPDATES=2 if QUICK else 512
EVAL_EVERY=1 if QUICK else 64
NEW_TOKENS=24 if QUICK else 128
torch.set_num_threads(1)

def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()
def normal(text): return ' '.join(text.split()).casefold()
def file_hash(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for b in iter(lambda:f.read(1048576),b''): h.update(b)
    return h.hexdigest()
def write_json(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
def hash_files(path): return {p.name:file_hash(p) for p in sorted(Path(path).glob('*.safetensors'))}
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

def reference_probe(model,row):
    # Distribución completa de un estado fijo, no solo el token elegido.
    c=row['chosen_enc']; x=torch.tensor([c['ids']],dtype=torch.long,device='cuda')
    with torch.no_grad(),model.disable_adapter():
        return model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,c['start']-1].float().cpu()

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

def generate(model,tok,rows):
    result=[]
    end_ids={tok.convert_tokens_to_ids('<|im_end|>'),tok.convert_tokens_to_ids('<|endoftext|>')}
    if None in end_ids or len(end_ids)!=2: raise ValueError('Faltan los tokens de terminación')
    with torch.inference_mode():
        for row in rows:
            prefix=unpack_ids(tok.apply_chat_template([{'role':'user','content':row['prompt']}],tokenize=True,add_generation_prompt=True))
            if len(prefix)+NEW_TOKENS>MAX_CONTEXT: raise ValueError('Prompt de evaluación excede el horizonte')
            prompt_seed=(SEED+1+int(row['prompt_hash'][:16],16))%(2**63-1)
            generator=torch.Generator(device='cuda').manual_seed(prompt_seed)
            actions=[]
            for _ in range(NEW_TOKENS):
                x=torch.tensor([prefix+actions],device='cuda')
                logits=model(input_ids=x,use_cache=False).logits[0,-1].float()
                action=int(torch.multinomial(logits.softmax(-1),1,generator=generator)); actions.append(action)
                if action in end_ids: break
            result.append({'prompt_hash':row['prompt_hash'],'prompt':row['prompt'],'seed':prompt_seed,'ids':actions,
                           'text':tok.decode(actions,skip_special_tokens=True,clean_up_tokenization_spaces=False),
                           'ended_with':tok.convert_ids_to_tokens(actions[-1]) if actions[-1] in end_ids else 'límite'})
    return result

def score_external(test,generated):
    meta=json.loads((REWARD/'reward-meta.json').read_text(encoding='utf-8'))
    if file_hash(REWARD/meta['head_file'])!=meta['head_sha256'] or file_hash(REWARD/meta['adapter']/'adapter_model.safetensors')!=meta['adapter_sha256']:
        raise ValueError('Las huellas del reward model no coinciden')
    snap=Path(snapshot_download(meta['model'],revision=meta['revision'],local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
    if hash_files(snap)!=meta['weights_sha256']: raise ValueError('Pesos base del reward model no coinciden')
    tok=AutoTokenizer.from_pretrained(REWARD/meta['adapter'],local_files_only=True)
    base=AutoModel.from_pretrained(meta['model'],revision=meta['revision'],dtype=torch.float32,local_files_only=OFFLINE).to('cuda')
    model=PeftModel.from_pretrained(base,REWARD/meta['adapter']).eval()
    weight=load_file(str(REWARD/meta['head_file']),device='cpu')['weight'].to('cuda').float()
    def score(q,a):
        if any(s and s in q+a for s in tok.all_special_tokens): raise ValueError('Grafía de control en contenido')
        ids=unpack_ids(tok.apply_chat_template([{'role':'user','content':q},{'role':'assistant','content':a}],tokenize=True,add_generation_prompt=False))
        if len(ids)>meta['max_context']: raise ValueError('Respuesta completa excede contexto del RM')
        x=torch.tensor([ids],device='cuda'); h=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).last_hidden_state[0,-1].float()
        v=float((weight@h).item())
        if not math.isfinite(v): raise ValueError('Recompensa no finita')
        return v
    with torch.inference_mode():
        pairs=[]
        for r in test:
            try:
                pairs.append({'prompt_hash':r['prompt_hash'],'chosen':score(r['prompt'],r['chosen']),
                              'rejected':score(r['prompt'],r['rejected'])})
            except ValueError as exc:
                pairs.append({'prompt_hash':r['prompt_hash'],'chosen':None,'rejected':None,'unavailable':str(exc)})
        for samples in generated.values():
            for r in samples:
                try: r['reward']=score(r['prompt'],r['text'])
                except ValueError as exc: r['reward']=None; r['reward_unavailable']=str(exc)
    del weight,model,base,tok; gc.collect(); torch.cuda.empty_cache()
    return pairs,generated

def main():
    if not torch.cuda.is_available(): raise RuntimeError('Este laboratorio requiere CUDA')
    OUT.mkdir(parents=True,exist_ok=True)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    reward_path=REWARD/'reward-report.json'
    prior=json.loads(reward_path.read_text(encoding='utf-8'))
    tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
    train,val,test=collect_pairs(tok,prior)
    snap=Path(snapshot_download(MODEL,revision=REV,local_files_only=OFFLINE,
                                allow_patterns=['*.safetensors','tokenizer.json','tokenizer_config.json']))
    hashes=hash_files(snap)
    if not hashes: raise ValueError('No hay pesos base safetensors')
    tokenizer_hashes={name:file_hash(snap/name) for name in ('tokenizer.json','tokenizer_config.json')}
    base=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=torch.float32,local_files_only=OFFLINE).to('cuda')
    base.config.use_cache=False
    model=get_peft_model(base,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.,bias='none',task_type='CAUSAL_LM',
                                         target_modules=['q_proj','k_proj','v_proj','o_proj'])).eval()
    named_trainable=[(name,p) for name,p in model.named_parameters() if p.requires_grad]
    if not named_trainable or any('lora_' not in name for name,_ in named_trainable):
        raise ValueError('Solo los adaptadores LoRA pueden entrenarse')
    reference_scores(model,train+val+test)
    probe_before=reference_probe(model,val[0])
    reference_cache={name:[{'prompt_hash':r['prompt_hash'],'chosen_sha256':sha(r['chosen']),
                             'rejected_sha256':sha(r['rejected']),'chosen_logp':r['ref_chosen'],
                             'rejected_logp':r['ref_rejected'],
                             'chosen_start':r['chosen_enc']['start'],'rejected_start':r['rejected_enc']['start'],
                             'chosen_ids_sha256':sha(json.dumps(r['chosen_enc']['ids'],separators=(',',':'))),
                             'rejected_ids_sha256':sha(json.dumps(r['rejected_enc']['ids'],separators=(',',':')))} for r in rows]
                     for name,rows in (('train',train),('validation',val),('test',test))}
    write_json(OUT/'reference-scores.json',reference_cache)
    opt=torch.optim.AdamW([p for p in model.parameters() if p.requires_grad],lr=1e-5)
    history=[]; generated={}; processed=0; supervised=0
    def save(step):
        path=OUT/f'checkpoint-{step}'; model.save_pretrained(path,safe_serialization=True)
        tok.save_pretrained(path)
        manifest={'step':step,'model':MODEL,'revision':REV,'base_weights_sha256':hashes,'beta':BETA,
                  'adapter_sha256':file_hash(path/'adapter_model.safetensors'),
                  'reference_scores_sha256':file_hash(OUT/'reference-scores.json')}
        write_json(path/'manifest.json',manifest)
        return manifest
    checkpoints=[save(0)]
    torch.manual_seed(SEED+1); torch.cuda.manual_seed_all(SEED+1)
    generated['before']=generate(model,tok,test)
    test_before=evaluate(model,test)
    history.append({'step':0,'validation':evaluate(model,val),'processed_tokens':0,'supervised_tokens':0})
    for step in range(1,UPDATES+1):
        row=train[(step-1)%len(train)]; c,r=row['chosen_enc'],row['rejected_enc']
        opt.zero_grad(set_to_none=True)
        pc=sequence_logp(model,c['ids'],c['start']); pr=sequence_logp(model,r['ids'],r['start'])
        loss=dpo_loss(pc,pr,row['ref_chosen'],row['ref_rejected'],BETA)
        if not torch.isfinite(loss): raise ValueError('Pérdida DPO no finita')
        loss.backward(); torch.nn.utils.clip_grad_norm_([p for p in model.parameters() if p.requires_grad],1.); opt.step()
        processed+=len(c['ids'])+len(r['ids']); supervised+=c['response_tokens']+r['response_tokens']
        if step%EVAL_EVERY==0 or step==UPDATES:
            checkpoints.append(save(step))
            history.append({'step':step,'training_loss':float(loss.detach()),'validation':evaluate(model,val),
                            'processed_tokens':processed,'supervised_tokens':supervised})
    test_after=evaluate(model,test)
    probe_after=reference_probe(model,val[0])
    reference_change=float((probe_after-probe_before).abs().max())
    if not torch.allclose(probe_before,probe_after,atol=2e-5,rtol=2e-5):
        raise ValueError('La distribución de referencia ha cambiado')
    del probe_before,probe_after
    torch.manual_seed(SEED+1); torch.cuda.manual_seed_all(SEED+1)
    generated['after']=generate(model,tok,test)
    del pc,pr,loss
    del opt,model,base,tok; gc.collect(); torch.cuda.empty_cache()
    pairs,generated=score_external(test,generated)
    scored_pairs=[r for r in pairs if r['chosen'] is not None and r['rejected'] is not None]
    reward_metrics={'pair_accuracy_with_ties_half':sum(1 if r['chosen']>r['rejected'] else .5 if r['chosen']==r['rejected'] else 0 for r in scored_pairs)/len(scored_pairs) if scored_pairs else None,
                    'pair_scored':len(scored_pairs),'pair_requested':len(pairs),
                    'sample_reward_mean':{name:(sum(r['reward'] for r in rows if r['reward'] is not None)/sum(r['reward'] is not None for r in rows)) if any(r['reward'] is not None for r in rows) else None for name,rows in generated.items()},
                    'sample_scored':{name:sum(r['reward'] is not None for r in rows) for name,rows in generated.items()},
                    'sample_requested':{name:len(rows) for name,rows in generated.items()}}
    before={r['prompt_hash']:r['reward'] for r in generated['before'] if r['reward'] is not None}
    after={r['prompt_hash']:r['reward'] for r in generated['after'] if r['reward'] is not None}
    paired=[after[key]-before[key] for key in before.keys() & after.keys()]
    reward_metrics['paired_prompts']=len(paired)
    reward_metrics['paired_reward_change']=sum(paired)/len(paired) if paired else None
    data_meta=({'kind':'JSONL local, origen no verificado','sha256':file_hash(LOCAL)} if LOCAL else
               {'kind':'Hugging Face','id':DATA,'revision':DATA_REV})
    report={'model':MODEL,'revision':REV,'base_weights_sha256':hashes,'tokenizer_sha256':tokenizer_hashes,
            'quick':QUICK,'seed':SEED,'beta':BETA,
            'data_policy':'pares de corpus fuera de política',
            'source':data_meta,'reward_report_sha256':file_hash(reward_path),
            'split_prompt_hashes':{'train':[r['prompt_hash'] for r in train],'validation':[r['prompt_hash'] for r in val],
                                   'test':[r['prompt_hash'] for r in test]},
            'reference':{'description':'base congelada con adaptador desactivado, sumas precalculadas por respuesta con EOS',
                         'scores_sha256':file_hash(OUT/'reference-scores.json'),
                         'max_probe_logit_change':reference_change,
                         'processed_tokens':sum(len(r['chosen_enc']['ids'])+len(r['rejected_enc']['ids']) for r in train+val+test)},
            'training':{'updates':UPDATES,'learning_rate':1e-5,'rank':8,'alpha':16,'dropout':0,
                        'max_context':MAX_CONTEXT,'batch_pairs':1},'checkpoints':checkpoints,'history':history,
            'heldout_before':test_before,'heldout_after':test_after,
            'generation':{'seed_rule':'(2021 + primeros 64 bits del hash del prompt) módulo (2^63-1)',
                          'temperature':1,'top_k':None,'top_p':None,'max_new_tokens':NEW_TOKENS,
                          'end_tokens':['<|im_end|>','<|endoftext|>']},
            'external_reward':{'metadata_sha256':file_hash(REWARD/'reward-meta.json'),'metrics':reward_metrics,
                               'test_pairs':pairs,'generated':generated,
                               'limitation':'Modelo aprendido sobre preferencias; no es verdad ni evaluación humana.'},
            'limitations':'Una semilla y evaluación pequeña. Sin equivalencia entre etiquetas sintéticas y humanas. Separación por prompt exacto; no detecta paráfrasis.'}
    write_json(OUT/'dpo-report.json',report)
    print('Train/val/test:',len(train),len(val),len(test),'actualizaciones:',UPDATES,flush=True)
    print('Log-probabilidades y margen:',json.dumps(history[-1]['validation'],ensure_ascii=False),flush=True)
    print('Informe:',OUT/'dpo-report.json',flush=True)

if __name__=='__main__': main()
