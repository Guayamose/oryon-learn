"""Destilación por token con prefijos de maestro o alumno y KL de partición."""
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
from peft import LoraConfig, PeftModel, get_peft_model
from transformers import AutoModelForCausalLM, AutoTokenizer

QUICK=os.getenv('ORYON_QUICK')=='1'; OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
OUT=Path(os.getenv('ORYON_DISTILL_DIR','./oryon-distill'))
TEACHER='Qwen/Qwen2.5-1.5B-Instruct'; TREV='989aa7980e4cf806f80c7fef2b1adb7bc71aa306'
STUDENT='Qwen/Qwen2.5-0.5B-Instruct'; SREV='7ae557604adf67be50417f59c2c2f167def9a775'
SEED=2220; DATA_SEED=220022
N_TRAIN,N_VAL,N_TEST=(8,4,4) if QUICK else (512,64,64)
MAX_NEW=12 if QUICK else 48; K=32; TEMP=2.; LR=1e-5
ROUNDS=1 if QUICK else 4; UPDATES=2 if QUICK else 32
torch.set_num_threads(1)

def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()
def file_hash(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1048576),b''): h.update(chunk)
    return h.hexdigest()
def unpack(value): return value['input_ids'] if isinstance(value,Mapping) else value
def write_json(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')

def parse_answer(text):
    if not isinstance(text,str) or len(text)>256: return None
    match=re.fullmatch(r'\s*<answer>\s*([+-]?(?:0|[1-9][0-9]{0,7}))\s*</answer>\s*',text,flags=re.ASCII)
    return int(match.group(1)) if match else None

def make_tasks():
    tasks=[]
    for a in range(2,41):
        for b in range(2,21):
            for op in ('+','-','*'):
                if op in ('+','*') and a<b: continue
                answer=a+b if op=='+' else a-b if op=='-' else a*b
                text=f'Calculate {a} {op} {b}. Reply only as <answer>INTEGER</answer>.'
                tasks.append({'id':sha(text),'prompt':text,'answer':answer})
    random.Random(DATA_SEED).shuffle(tasks)
    total=N_TRAIN+N_VAL+N_TEST
    if total>len(tasks): raise ValueError('Faltan tareas')
    groups=(tasks[:N_TRAIN],tasks[N_TRAIN:N_TRAIN+N_VAL],tasks[N_TRAIN+N_VAL:total])
    ids=[{row['id'] for row in group} for group in groups]
    if any(ids[i]&ids[j] for i in range(3) for j in range(i)): raise ValueError('Particiones solapadas')
    return groups

def fingerprint(repo,revision):
    folder=Path(snapshot_download(repo,revision=revision,local_files_only=OFFLINE,
                                  allow_patterns=['*.safetensors','tokenizer.json','tokenizer_config.json']))
    weights={p.name:file_hash(p) for p in sorted(folder.glob('*.safetensors'))}
    if not weights: raise ValueError('No se encontraron los pesos del checkpoint')
    return {'model':repo,'revision':revision,'weights_sha256':weights,
            'tokenizer_sha256':{p.name:file_hash(p) for p in (folder/'tokenizer.json',folder/'tokenizer_config.json') if p.exists()}}

def check_tokenizers(a,b):
    if a.get_vocab()!=b.get_vocab() or a.all_special_tokens!=b.all_special_tokens or a.all_special_ids!=b.all_special_ids:
        raise ValueError('Vocabularios o tokens especiales distintos')
    if a.special_tokens_map!=b.special_tokens_map or a.chat_template!=b.chat_template:
        raise ValueError('Plantillas o asignaciones especiales distintas')
    if a.backend_tokenizer.to_str()!=b.backend_tokenizer.to_str():
        raise ValueError('El tokenizador rápido no es idéntico')
    return {'vocabulary_size':len(a),'backend_sha256':sha(a.backend_tokenizer.to_str()),
            'chat_template_sha256':sha(a.chat_template or ''),'special_tokens':a.all_special_tokens,
            'special_ids':a.all_special_ids}

def prompt_ids(tok,text):
    if any(s and s in text for s in tok.all_special_tokens): raise ValueError('Grafía de control en prompt')
    ids=unpack(tok.apply_chat_template([{'role':'user','content':text}],tokenize=True,add_generation_prompt=True))
    if not ids: raise ValueError('Prompt vacío')
    return ids

def rollout(model,tok,task,seed,greedy):
    prefix=prompt_ids(tok,task['prompt']); actions=[]
    end={tok.convert_tokens_to_ids('<|im_end|>'),tok.convert_tokens_to_ids('<|endoftext|>')}
    if None in end or tok.unk_token_id in end: raise ValueError('Faltan tokens de cierre')
    generator=torch.Generator(device='cuda').manual_seed(seed); calls=consumed=0
    with torch.inference_mode():
        for _ in range(MAX_NEW):
            x=torch.tensor([prefix+actions],device='cuda'); calls+=1; consumed+=x.numel()
            logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,-1].float()
            token=int(logits.argmax()) if greedy else int(torch.multinomial(logits.softmax(-1),1,generator=generator))
            actions.append(token)
            if token in end: break
    content=actions[:-1] if actions[-1] in end else actions
    special=any(t in tok.all_special_ids for t in content)
    text=tok.decode(content,skip_special_tokens=False,clean_up_tokenization_spaces=False)
    parsed=None if special else parse_answer(text)
    return {'id':task['id'],'prefix':prefix,'actions':actions,'parsed':parsed,'answer':task['answer'],
            'correct':parsed==task['answer'],'ended_with':'eos' if actions[-1] in end else 'límite',
            'internal_special':special,'seed':seed,'calls':calls,'input_tokens':consumed}

def evaluate(model,tok,tasks):
    rows=[rollout(model,tok,t,(SEED+1+int(t['id'][:16],16))%(2**63-1),True) for t in tasks]
    return {'count':len(rows),'correct':sum(r['correct'] for r in rows),
            'accuracy':sum(r['correct'] for r in rows)/len(rows),
            'mean_length':sum(len(r['actions']) for r in rows)/len(rows),
            'generated_tokens':sum(len(r['actions']) for r in rows),
            'forward_calls':sum(r['calls'] for r in rows),'forward_input_tokens':sum(r['input_tokens'] for r in rows),
            'rows':rows}

def load_model(repo,revision):
    model=AutoModelForCausalLM.from_pretrained(repo,revision=revision,local_files_only=OFFLINE,
                                               dtype=torch.bfloat16).to('cuda').eval()
    model.config.use_cache=False
    return model

def load_student(adapter=None,trainable=False):
    base=load_model(STUDENT,SREV)
    if adapter is None:
        model=get_peft_model(base,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.,bias='none',task_type='CAUSAL_LM',
                                              target_modules=['q_proj','k_proj','v_proj','o_proj']))
    else: model=PeftModel.from_pretrained(base,adapter,is_trainable=trainable)
    model.eval()
    if trainable and not any(p.requires_grad and 'lora_' in n for n,p in model.named_parameters()):
        raise ValueError('No hay parámetros LoRA entrenables')
    if trainable and any(p.requires_grad and 'lora_' not in n for n,p in model.named_parameters()):
        raise ValueError('La base debe estar congelada')
    return model

def teacher_targets(model,rows):
    # Las posiciones corresponden a cada token generado, incluido EOS si existe.
    total_calls=total_tokens=0; result=[]
    with torch.inference_mode():
        for row in rows:
            prefix,actions=row['prefix'],row['actions']
            if not prefix or not actions: raise ValueError('Secuencia vacía')
            x=torch.tensor([prefix+actions],device='cuda'); total_calls+=1; total_tokens+=x.numel()
            logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,len(prefix)-1:-1].float()/TEMP
            if K<=0 or K>=logits.shape[-1]: raise ValueError('K fuera del vocabulario')
            log_norm=logits.logsumexp(-1); top,indices=logits.topk(K,dim=-1)
            remaining=logits.scatter(-1,indices,float('-inf')).logsumexp(-1)-log_norm
            result.append({'id':row['id'],'prefix':prefix,'actions':actions,'indices':indices.cpu().tolist(),
                           'top_logp':(top-log_norm[:,None]).cpu().tolist(),'rest_logp':remaining.cpu().tolist()})
    return result,{'forward_calls':total_calls,'forward_input_tokens':total_tokens,
                   'supervised_tokens':sum(len(r['actions']) for r in rows)}

def partition_kl(student_logits,teacher_logp,indices,reverse,temperature):
    if temperature<=0 or not math.isfinite(temperature): raise ValueError('Temperatura inválida')
    if student_logits.ndim!=2 or indices.ndim!=2 or teacher_logp.shape!=(indices.shape[0],indices.shape[1]+1):
        raise ValueError('Formas incompatibles')
    if student_logits.shape[0]!=indices.shape[0] or indices.shape[1]>=student_logits.shape[1]: raise ValueError('Partición inválida')
    if bool((indices<0).any()) or bool((indices>=student_logits.shape[1]).any()): raise ValueError('ID inválido')
    if indices.shape[1]>1 and bool((indices.sort(-1).values[:,1:]==indices.sort(-1).values[:,:-1]).any()): raise ValueError('IDs repetidos')
    scaled=student_logits.float()/temperature
    normalizer=scaled.logsumexp(-1); top=scaled.gather(-1,indices)-normalizer[:,None]
    rest=scaled.scatter(-1,indices,float('-inf')).logsumexp(-1)-normalizer
    q=torch.cat((top,rest[:,None]),-1); p=teacher_logp.float()
    if not torch.isfinite(p).all() or not torch.isfinite(q).all(): raise ValueError('Probabilidad no finita')
    if not torch.allclose(p.logsumexp(-1),torch.zeros_like(p[:,0]),atol=1e-5,rtol=1e-5): raise ValueError('Maestro no normalizado')
    result=(q.exp()*(q-p)).sum(-1) if reverse else (p.exp()*(p-q)).sum(-1)
    return result.mean()*temperature**2

def train_one(model,optimizer,row,reverse):
    prefix,actions=row['prefix'],row['actions']; x=torch.tensor([prefix+actions],device='cuda')
    logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,len(prefix)-1:-1]
    indices=torch.tensor(row['indices'],device='cuda',dtype=torch.long)
    teacher=torch.tensor([a+[b] for a,b in zip(row['top_logp'],row['rest_logp'])],device='cuda')
    optimizer.zero_grad(set_to_none=True); loss=partition_kl(logits,teacher,indices,reverse,TEMP)
    if not torch.isfinite(loss): raise ValueError('Pérdida no finita')
    loss.backward(); torch.nn.utils.clip_grad_norm_([p for p in model.parameters() if p.requires_grad],1.)
    optimizer.step()
    return float(loss.detach()),len(actions),len(prefix)+len(actions)

def release(*objects):
    # La llamada debe ir precedida de `del` de las referencias del llamador.
    gc.collect(); torch.cuda.empty_cache()

def main():
    if not torch.cuda.is_available(): raise RuntimeError('Este laboratorio requiere CUDA')
    if not torch.cuda.is_bf16_supported(): raise RuntimeError('Este laboratorio requiere bfloat16 en CUDA')
    OUT.mkdir(parents=True,exist_ok=True); random.seed(SEED); np.random.seed(SEED)
    torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    train,val,test=make_tasks()
    teacher_tok=AutoTokenizer.from_pretrained(TEACHER,revision=TREV,local_files_only=OFFLINE)
    tok=AutoTokenizer.from_pretrained(STUDENT,revision=SREV,local_files_only=OFFLINE)
    identity=check_tokenizers(teacher_tok,tok)
    provenance=[fingerprint(TEACHER,TREV),fingerprint(STUDENT,SREV)]
    teacher=load_model(TEACHER,TREV)
    teacher_test=evaluate(teacher,teacher_tok,test)
    teacher_validation=evaluate(teacher,teacher_tok,val)
    teacher_rows=[rollout(teacher,teacher_tok,t,(SEED+int(t['id'][:16],16))%(2**63-1),True) for t in train]
    off_targets,off_cost=teacher_targets(teacher,teacher_rows)
    del teacher; release()
    student=load_student(); baseline=evaluate(student,tok,test); baseline_validation=evaluate(student,tok,val)
    del student; release()
    runs=[]
    for mode in ('off_forward','off_reverse','on_forward','on_reverse'):
        random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
        run_dir=OUT/mode; run_dir.mkdir(parents=True,exist_ok=True)
        student=load_student(trainable=True)
        adapter=run_dir/'checkpoint-0'; student.save_pretrained(adapter,safe_serialization=True)
        del student; release()
        optim_path=run_dir/'optimizer.pt'; history=[]
        total_train_tokens=total_supervised=total_generated=0
        generation_calls=generation_input_tokens=0
        teacher_scoring={'forward_calls':0,'forward_input_tokens':0,'supervised_tokens':0}
        for round_index in range(ROUNDS):
            if mode.startswith('on_'):
                student=load_student(adapter,trainable=False)
                rows=[rollout(student,tok,t,(SEED+round_index*len(train)+int(t['id'][:16],16))%(2**63-1),False) for t in train]
                total_generated+=sum(len(r['actions']) for r in rows)
                generation_calls+=sum(r['calls'] for r in rows); generation_input_tokens+=sum(r['input_tokens'] for r in rows)
                del student; release()
                teacher=load_model(TEACHER,TREV)
                targets,cost=teacher_targets(teacher,rows)
                del teacher; release()
                for name in teacher_scoring: teacher_scoring[name]+=cost[name]
            else: targets=off_targets
            student=load_student(adapter,trainable=True)
            params=[p for p in student.parameters() if p.requires_grad]; optimizer=torch.optim.AdamW(params,lr=LR)
            if round_index>0: optimizer.load_state_dict(torch.load(optim_path,map_location='cpu',weights_only=True))
            losses=[]
            for update in range(UPDATES):
                row=targets[(round_index*UPDATES+update)%len(targets)]
                loss,supervised,processed=train_one(student,optimizer,row,mode.endswith('reverse'))
                losses.append(loss); total_train_tokens+=processed; total_supervised+=supervised
            adapter=run_dir/f'checkpoint-{(round_index+1)*UPDATES}'
            student.save_pretrained(adapter,safe_serialization=True); torch.save(optimizer.state_dict(),optim_path)
            validation=evaluate(student,tok,val)
            history.append({'step':(round_index+1)*UPDATES,'validation':validation,'mean_loss':sum(losses)/len(losses),
                            'training_input_tokens':total_train_tokens,'supervised_tokens':total_supervised,
                            'student_generation_tokens':total_generated,'student_generation_calls':generation_calls,
                            'student_generation_input_tokens':generation_input_tokens,
                            'adapter_sha256':file_hash(adapter/'adapter_model.safetensors')})
            del optimizer,params,student; release()
        student=load_student(adapter,trainable=False); final=evaluate(student,tok,test)
        del student; release()
        runs.append({'condition':mode,'seed':SEED,'history':history,'test_after':final,
                     'teacher_scoring_cost':teacher_scoring if mode.startswith('on_') else off_cost,
                     'cost_note':'El cache fuera de política se comparte; costes de evaluación y generación se registran aparte, no son FLOPs medidos.'})
    report={'source':'aritmética generada como m20-l22; no garantiza ausencia en preentrenamiento',
            'models':provenance,'tokenizer_identity':identity,'quick':QUICK,'seed':SEED,'data_seed':DATA_SEED,
            'splits':{'train':[r['id'] for r in train],'validation':[r['id'] for r in val],'test':[r['id'] for r in test]},
            'config':{'top_k':K,'temperature':TEMP,'rounds':ROUNDS,'updates_per_round':UPDATES,'max_new_tokens':MAX_NEW,
                      'mask':'todos los tokens generados, incluido EOS; no hay padding','teacher':'prefijos greedy',
                      'student':'muestras softmax completo a temperatura 1, sin truncar',
                      'correctness':'respuesta estricta válida aunque alcance el límite sin EOS; la terminación se registra'},
            'teacher_test':teacher_test,'student_baseline_test':baseline,'teacher_validation':teacher_validation,
            'student_baseline_validation':baseline_validation,'runs':runs,
            'off_policy_generation':{'generated_tokens':sum(len(r['actions']) for r in teacher_rows),
                                     'forward_calls':sum(r['calls'] for r in teacher_rows),
                                     'forward_input_tokens':sum(r['input_tokens'] for r in teacher_rows)},
            'limits':'KL entre top-k del maestro y masa restante, no KL del vocabulario completo. Los prefijos on-policy se congelan durante cada ronda, por lo que el gradiente no incluye cambio de distribución de prefijos. No es la implementación exacta de MiniLLM. Muestras pequeñas no prueban mejora ni generalización.'}
    write_json(OUT/'distill-report.json',report)
    print('Informe:',OUT/'distill-report.json',flush=True)

if __name__=='__main__': main()
