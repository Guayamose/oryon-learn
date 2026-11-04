"""GRPO/RLOO con recompensa aritmética verificable, sin crítico."""
import gc
import hashlib
import json
import math
import os
import random
import re
from collections.abc import Mapping
from pathlib import Path

import numpy as np
import torch
from huggingface_hub import snapshot_download
from peft import LoraConfig, get_peft_model
from torch.nn import functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer

QUICK=os.getenv('ORYON_QUICK')=='1'
OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
MODE=os.getenv('ORYON_GRPO_VARIANT','grpo')
if MODE not in ('grpo','dr_grpo','rloo'): raise ValueError('Variante GRPO desconocida')
OUT=Path(os.getenv('ORYON_GRPO_DIR','./oryon-grpo'))
MODEL='Qwen/Qwen2.5-0.5B-Instruct'
REV='7ae557604adf67be50417f59c2c2f167def9a775'
SEED=2220; DATA_SEED=220022
GROUP=2 if QUICK else 8
MAX_NEW=12 if QUICK else 48
UPDATES=2 if QUICK else 128
EPOCHS=1 if QUICK else 2
N_TRAIN,N_VAL,N_TEST=(8,4,4) if QUICK else (512,64,64)
BETA=.01; CLIP=.2; LR=1e-5
torch.set_num_threads(1)

def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()
def file_hash(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1048576),b''): h.update(chunk)
    return h.hexdigest()
def write_json(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
def unpack_ids(value): return value['input_ids'] if isinstance(value,Mapping) else value

def parse_answer(text):
    # Solo un entero dentro de una única etiqueta completa. Nunca se ejecuta texto.
    if not isinstance(text,str) or len(text)>256: return None
    match=re.fullmatch(r'\s*<answer>\s*([+-]?(?:0|[1-9][0-9]{0,7}))\s*</answer>\s*',text,flags=re.ASCII)
    return int(match.group(1)) if match else None

def decode_answer(tok,actions,end):
    if not actions: raise ValueError('No hay tokens generados')
    content=actions[:-1] if actions[-1] in end else actions
    internal_special=any(token in tok.all_special_ids for token in content)
    text=tok.decode(content,skip_special_tokens=False,clean_up_tokenization_spaces=False)
    return text, None if internal_special else parse_answer(text), internal_special

def make_tasks():
    tasks=[]
    for a in range(2,41):
        for b in range(2,21):
            for op in ('+','-','*'):
                if op in ('+','*') and a<b: continue
                answer=a+b if op=='+' else a-b if op=='-' else a*b
                text=f'Calculate {a} {op} {b}. Reply only as <answer>INTEGER</answer>.'
                tasks.append({'id':sha(text),'prompt':text,'answer':answer,'a':a,'b':b,'operation':op})
    random.Random(DATA_SEED).shuffle(tasks)
    total=N_TRAIN+N_VAL+N_TEST
    if total>len(tasks): raise ValueError('Faltan problemas distintos')
    train=tasks[:N_TRAIN]; val=tasks[N_TRAIN:N_TRAIN+N_VAL]; test=tasks[N_TRAIN+N_VAL:total]
    ids=[{x['id'] for x in part} for part in (train,val,test)]
    if any(ids[i]&ids[j] for i in range(3) for j in range(i+1,3)): raise ValueError('Solapamiento exacto de prompts')
    return train,val,test

def group_advantages(rewards,mode):
    rewards=torch.as_tensor(rewards,dtype=torch.float32)
    if rewards.ndim!=1 or rewards.numel()<2 or not torch.isfinite(rewards).all(): raise ValueError('Grupo inválido')
    centered=rewards-rewards.mean()
    if mode=='rloo': return centered*rewards.numel()/(rewards.numel()-1)
    if mode=='dr_grpo': return centered
    if mode=='grpo':
        std=rewards.std(unbiased=False)
        return torch.zeros_like(centered) if float(std)==0 else centered/std
    raise ValueError('Variante desconocida')

def token_objective(new,old,ref,adv,mask,beta,clip,mode,max_new):
    if new.ndim!=2 or new.shape!=old.shape or new.shape!=ref.shape or new.shape!=mask.shape:
        raise ValueError('Formas de tokens incompatibles')
    if adv.ndim!=1 or adv.shape[0]!=new.shape[0] or not torch.isfinite(adv).all(): raise ValueError('Ventajas inválidas')
    if not math.isfinite(beta) or beta<0 or not 0<=clip<1 or max_new<1: raise ValueError('Hiperparámetros inválidos')
    m=mask.to(dtype=new.dtype); lengths=m.sum(-1)
    if bool((lengths<=0).any()) or bool(((m!=0)&(m!=1)).any()): raise ValueError('Máscara inválida')
    logratio=torch.where(m.bool(),new-old,torch.zeros_like(new))
    if not torch.isfinite(logratio[m.bool()]).all(): raise ValueError('Ratio no finito')
    ratio=torch.exp(logratio); delta=torch.where(m.bool(),ref-new,torch.zeros_like(new))
    k3=torch.expm1(delta)-delta
    if not torch.isfinite(ratio[m.bool()]).all() or not torch.isfinite(k3[m.bool()]).all(): raise ValueError('Desbordamiento')
    scalar=adv[:,None]
    policy=-torch.minimum(ratio*scalar,ratio.clamp(1-clip,1+clip)*scalar)
    if mode=='dr_grpo':
        denom=new.shape[0]*max_new
        policy_loss=(policy*m).sum()/denom; kl_loss=(k3*m).sum()/denom
    elif mode=='rloo':
        policy_loss=(policy*m).sum()/new.shape[0]; kl_loss=(k3*m).sum()/new.shape[0]
    elif mode=='grpo':
        policy_loss=((policy*m).sum(-1)/lengths).mean()
        kl_loss=((k3*m).sum(-1)/lengths).mean()
    else: raise ValueError('Variante desconocida')
    return policy_loss+beta*kl_loss,policy_loss,kl_loss

def prompt_ids(tok,text):
    if any(s and s in text for s in tok.all_special_tokens): raise ValueError('Grafía de control en el prompt')
    ids=unpack_ids(tok.apply_chat_template([{'role':'user','content':text}],tokenize=True,add_generation_prompt=True))
    if not ids: raise ValueError('Prompt vacío')
    return ids

def stats(model,prefix,actions,reference=False):
    x=torch.tensor([prefix+actions],dtype=torch.long,device='cuda')
    manager=model.disable_adapter() if reference else None
    if manager is not None: manager.__enter__()
    try:
        logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,len(prefix)-1:-1].float()
        logp=logits.log_softmax(-1); target=torch.tensor(actions,dtype=torch.long,device='cuda')
        selected=logp.gather(1,target[:,None]).squeeze(1)
        entropy=-(logp.exp()*logp).sum(-1)
        return selected,entropy
    finally:
        if manager is not None: manager.__exit__(None,None,None)

def rollout(model,tok,task,seed,greedy=False):
    prefix=prompt_ids(tok,task['prompt']); actions=[]; sampled_logp=[]
    if len(prefix)+MAX_NEW>model.config.max_position_embeddings: raise ValueError('El prompt no cabe en contexto')
    generator=torch.Generator(device='cuda').manual_seed(seed)
    end={tok.convert_tokens_to_ids('<|im_end|>'),tok.convert_tokens_to_ids('<|endoftext|>')}
    model.eval()
    with torch.no_grad():
        for _ in range(MAX_NEW):
            x=torch.tensor([prefix+actions],dtype=torch.long,device='cuda')
            logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,-1].float()
            logp=logits.log_softmax(-1)
            token=int(logp.argmax()) if greedy else int(torch.multinomial(logp.exp(),1,generator=generator))
            actions.append(token); sampled_logp.append(float(logp[token]))
            if token in end: break
        old,entropy=stats(model,prefix,actions)
        ref,_=stats(model,prefix,actions,reference=True)
        if not torch.allclose(old,torch.tensor(sampled_logp,device='cuda'),atol=2e-4,rtol=2e-4):
            raise ValueError('El muestreo y la evaluación no coinciden')
    text,parsed,internal_special=decode_answer(tok,actions,end)
    return {'task_id':task['id'],'prefix':prefix,'actions':actions,'text':text,'parsed':parsed,
            'answer':task['answer'],'reward':float(parsed==task['answer']),
            'internal_special':internal_special,
            'old_logp':old.tolist(),'ref_logp':ref.tolist(),'entropy':entropy.tolist(),
            'ended_with':tok.convert_ids_to_tokens(actions[-1]) if actions[-1] in end else 'límite','seed':seed}

def generate_group(model,tok,task,step):
    group=[]
    for i in range(GROUP):
        seed=(SEED+step*GROUP+i+int(task['id'][:16],16))%(2**63-1)
        group.append(rollout(model,tok,task,seed))
    return group

def padded_objective(model,rows,adv):
    width=max(len(r['actions']) for r in rows)
    if width>MAX_NEW: raise ValueError('Longitud mayor que el horizonte')
    new=[]; old=[]; ref=[]; mask=[]
    for row in rows:
        p,_=stats(model,row['prefix'],row['actions']); n=len(row['actions']); padding=width-n
        new.append(F.pad(p,(0,padding)))
        old.append(F.pad(torch.tensor(row['old_logp'],device='cuda'),(0,padding)))
        ref.append(F.pad(torch.tensor(row['ref_logp'],device='cuda'),(0,padding)))
        mask.append(F.pad(torch.ones(n,device='cuda'),(0,padding)))
    return token_objective(torch.stack(new),torch.stack(old),torch.stack(ref),adv.to('cuda'),torch.stack(mask),
                           BETA,CLIP,MODE,MAX_NEW)

def evaluate(model,tok,tasks):
    rows=[]
    for task in tasks:
        seed=(SEED+1+int(task['id'][:16],16))%(2**63-1)
        rows.append(rollout(model,tok,task,seed,greedy=True))
    return {'count':len(rows),'accuracy':sum(r['reward'] for r in rows)/len(rows),
            'mean_length':sum(len(r['actions']) for r in rows)/len(rows),'rows':rows}

def reference_probe(model,tok,task):
    ids=prompt_ids(tok,task['prompt']); x=torch.tensor([ids],dtype=torch.long,device='cuda')
    with torch.no_grad(),model.disable_adapter():
        return model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,-1].float().cpu()

def load_policy():
    snapshot=Path(snapshot_download(MODEL,revision=REV,local_files_only=OFFLINE,
                                    allow_patterns=['*.safetensors','tokenizer.json','tokenizer_config.json']))
    weights={p.name:file_hash(p) for p in sorted(snapshot.glob('*.safetensors'))}
    if not weights: raise ValueError('Faltan pesos base')
    tokenizer_hashes={name:file_hash(snapshot/name) for name in ('tokenizer.json','tokenizer_config.json')}
    tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
    base=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=torch.float32,local_files_only=OFFLINE).to('cuda')
    base.config.use_cache=False
    model=get_peft_model(base,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.,bias='none',task_type='CAUSAL_LM',
                                         target_modules=['q_proj','k_proj','v_proj','o_proj'])).eval()
    named=[(n,p) for n,p in model.named_parameters() if p.requires_grad]
    if not named or any('lora_' not in n for n,_ in named): raise ValueError('Solo LoRA debe entrenarse')
    return base,model,tok,[p for _,p in named],{'weights_sha256':weights,'tokenizer_sha256':tokenizer_hashes}

def main():
    if not torch.cuda.is_available(): raise RuntimeError('Este laboratorio requiere CUDA')
    OUT.mkdir(parents=True,exist_ok=True)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    train,val,test=make_tasks()
    base,model,tok,params,provenance=load_policy()
    opt=torch.optim.AdamW(params,lr=LR)
    def checkpoint(step):
        path=OUT/f'checkpoint-{step}'; model.save_pretrained(path,safe_serialization=True)
        item={'step':step,'model':MODEL,'revision':REV,'seed':SEED,'variant':MODE,
              'weights_sha256':provenance['weights_sha256'],'tokenizer_sha256':provenance['tokenizer_sha256'],
              'adapter_sha256':file_hash(path/'adapter_model.safetensors'),
              'group_std':'poblacional exacta sin epsilon; ventaja cero si std=0',
              'mask':'todos los tokens generados, incluido EOS; padding excluido',
              'purpose':'inferencia; no incluye estado de optimizador ni reanudación exacta'}
        write_json(path/'manifest.json',item)
        return item
    checkpoints=[checkpoint(0)]; initial=evaluate(model,tok,test); history=[]; rollouts=[]
    reference_before=reference_probe(model,tok,val[0])
    for step in range(UPDATES):
        task=train[step%len(train)]; group=generate_group(model,tok,task,step)
        rewards=[r['reward'] for r in group]
        adv=group_advantages(rewards,MODE)
        for row,value in zip(group,adv.tolist()): row['advantage']=value
        zero_variance=all(r==rewards[0] for r in rewards)
        # Control de que los rollouts guardados pertenecen a la política congelada.
        with torch.no_grad():
            for row in group:
                now,_=stats(model,row['prefix'],row['actions'])
                if not torch.allclose(now,torch.tensor(row['old_logp'],device='cuda'),atol=2e-4,rtol=2e-4):
                    raise ValueError('Log-probs antiguas no reproducen el muestreo')
        loss_value=policy_value=kl_value=None
        for _ in range(EPOCHS):
            opt.zero_grad(set_to_none=True)
            loss,policy_loss,kl_loss=padded_objective(model,group,adv)
            if not torch.isfinite(loss): raise ValueError('Pérdida no finita')
            loss.backward(); torch.nn.utils.clip_grad_norm_(params,1.); opt.step()
            loss_value=float(loss.detach()); policy_value=float(policy_loss.detach()); kl_value=float(kl_loss.detach())
        token_count=sum(len(r['actions']) for r in group)
        sampled_kl=sum(sum(a-b for a,b in zip(r['old_logp'],r['ref_logp'])) for r in group)/token_count
        history.append({'step':step+1,'task_id':task['id'],'accuracy':sum(rewards)/GROUP,
                        'mean_length':token_count/GROUP,'entropy':sum(sum(r['entropy']) for r in group)/token_count,
                        'sampled_log_ratio_per_token':sampled_kl,'zero_variance':zero_variance,
                        'zero_variance_fraction_cumulative':sum(x['zero_variance'] for x in history+[{'zero_variance':zero_variance}])/(step+1),
                        'loss':loss_value,'policy_loss':policy_value,'k3_surrogate':kl_value,
                        'generated_tokens':token_count})
        rollouts.append({'step':step+1,'group':group})
        if (step+1)%(1 if QUICK else 16)==0 or step+1==UPDATES:
            checkpoints.append(checkpoint(step+1))
    final=evaluate(model,tok,test); validation=evaluate(model,tok,val)
    reference_after=reference_probe(model,tok,val[0]); reference_change=float((reference_after-reference_before).abs().max())
    if not torch.allclose(reference_before,reference_after,atol=2e-5,rtol=2e-5): raise ValueError('La referencia cambió')
    report={'model':MODEL,'revision':REV,**provenance,
            'quick':QUICK,'variant':MODE,'seed':SEED,'data_seed':DATA_SEED,
            'task':'operaciones enteras generadas; respuesta solo entre etiquetas',
            'split_ids':{'train':[x['id'] for x in train],'validation':[x['id'] for x in val],'test':[x['id'] for x in test]},
            'config':{'group_size':GROUP,'max_new_tokens':MAX_NEW,'updates':UPDATES,'epochs_per_group':EPOCHS,
                      'beta':BETA,'clip':CLIP,'learning_rate':LR,'temperature':1,'top_k':None,'top_p':None,
                      'std':'poblacional exacta, sin epsilon; grupo sin varianza produce ventaja cero',
                      'mask':'todos los tokens generados, incluido EOS; padding excluido',
                      'grpo_denominator':'media por respuesta y después por grupo',
                      'dr_denominator':'G * horizonte máximo','rloo_denominator':'G, suma por secuencia'},
            'history':history,'checkpoints':checkpoints,'reference_probe_max_logit_change':reference_change,
            'test_before':initial,'test_after':final,'validation_after':validation,
            'limits':'Los resultados de entrenamiento son de los grupos muestreados, no exactitud general. k3 tiene valor esperado KL directa con muestras de la política actual y soporte común; sobre muestras congeladas es un surrogate y su gradiente no incorpora el cambio de distribución. RLOO aquí usa clipping por token: solo su dirección sin recorte y con muestras vigentes conserva el argumento de insesgadez del gradiente por secuencia. Las particiones excluyen prompts idénticos e inversiones conmutativas, pero no otras equivalencias ni contaminación del preentrenamiento.'}
    write_json(OUT/'grpo-report.json',report); write_json(OUT/'grpo-rollouts.json',rollouts)
    print('Variante:',MODE,'test inicial/final:',initial['accuracy'],final['accuracy'],flush=True)
    print('Informe:',OUT/'grpo-report.json',flush=True)
    del loss,policy_loss,kl_loss,opt,model,base; gc.collect(); torch.cuda.empty_cache()

if __name__=='__main__': main()
