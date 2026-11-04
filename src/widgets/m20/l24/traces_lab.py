"""Trazas del maestro filtradas por respuesta y SFT del alumno."""
import gc
import hashlib
import json
import math
import os
import random
import re
from collections import Counter
from collections.abc import Mapping
from pathlib import Path

import numpy as np
import torch
from huggingface_hub import snapshot_download
from peft import LoraConfig,get_peft_model
from transformers import AutoModelForCausalLM,AutoTokenizer

QUICK=os.getenv('ORYON_QUICK')=='1'; OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
OUT=Path(os.getenv('ORYON_TRACES_DIR','./oryon-traces'))
TEACHER='Qwen/Qwen2.5-1.5B-Instruct'; TEACHER_REV='989aa7980e4cf806f80c7fef2b1adb7bc71aa306'
STUDENT='Qwen/Qwen2.5-0.5B-Instruct'; STUDENT_REV='7ae557604adf67be50417f59c2c2f167def9a775'
SEED=2220; DATA_SEED=220022
N_TRAIN,N_VAL,N_TEST=(8,4,4) if QUICK else (512,64,64)
EVAL_MAX=12 if QUICK else 48; TRACE_MAX=48 if QUICK else 128
ATTEMPTS=2 if QUICK else 4; UPDATES=2 if QUICK else 128
torch.set_num_threads(1)

def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()
def file_hash(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1048576),b''): h.update(chunk)
    return h.hexdigest()
def write_json(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
def unpack(value): return value['input_ids'] if isinstance(value,Mapping) else value

def parse_answer(text):
    # Copiado de grpo_lab.py de m20-l22; no se evalúa código generado.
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

def trace_answer(text):
    # Solo se verifica la etiqueta final; la explicación no se verifica paso a paso.
    if not isinstance(text,str) or text.count('<answer>')!=1 or text.count('</answer>')!=1: return None
    match=re.search(r'(<answer>[^<>]*</answer>)\s*$',text,flags=re.ASCII)
    if match is None or not text[:match.start()].strip(): return None
    return parse_answer(match.group(1))

def files(repo,revision):
    path=Path(snapshot_download(repo,revision=revision,local_files_only=OFFLINE,allow_patterns=['*.safetensors','tokenizer.json','tokenizer_config.json']))
    weights={p.name:file_hash(p) for p in sorted(path.glob('*.safetensors'))}
    if not weights: raise ValueError('Faltan pesos safetensors')
    return {'weights':weights,'tokenizer':{n:file_hash(path/n) for n in ('tokenizer.json','tokenizer_config.json')}}

def load_model(repo,revision,dtype):
    tok=AutoTokenizer.from_pretrained(repo,revision=revision,local_files_only=OFFLINE)
    model=AutoModelForCausalLM.from_pretrained(repo,revision=revision,dtype=dtype,local_files_only=OFFLINE).to('cuda').eval()
    model.config.use_cache=False
    return tok,model

def prefix(tok,prompt):
    if any(s and s in prompt for s in tok.all_special_tokens): raise ValueError('Token de control en el prompt')
    return unpack(tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=True,add_generation_prompt=True))

def sample(tok,model,prompt,seed,max_new,greedy=False):
    ids=prefix(tok,prompt); actions=[];gen=torch.Generator(device='cuda').manual_seed(seed)
    end={tok.convert_tokens_to_ids('<|im_end|>'),tok.convert_tokens_to_ids('<|endoftext|>')};inputs=0
    if len(ids)+max_new>model.config.max_position_embeddings: raise ValueError('Horizon fuera de contexto')
    with torch.inference_mode():
        for _ in range(max_new):
            x=torch.tensor([ids+actions],device='cuda');inputs+=x.numel()
            logits=model(input_ids=x,use_cache=False).logits[0,-1].float()
            token=int(logits.argmax()) if greedy else int(torch.multinomial((logits/.8).softmax(-1),1,generator=gen))
            actions.append(token)
            if token in end: break
    text,answer,internal=decode_answer(tok,actions,end)
    return {'text':text,'actions':actions,'answer':answer,'internal_special':internal,
            'ended':actions[-1] in end,'end_token':actions[-1],'seed':seed,'input_tokens':inputs}

def evaluate(tok,model,tasks):
    rows=[]
    for row in tasks:
        result=sample(tok,model,row['prompt'],(SEED+1+int(row['id'][:16],16))%(2**63-1),EVAL_MAX,True)
        rows.append({'id':row['id'],'correct':result['answer']==row['answer'],'length':len(result['actions']),
                     'actions':result['actions'],'input_tokens':result['input_tokens'],'ended':result['ended']})
    return {'count':len(rows),'correct':sum(r['correct'] for r in rows),'accuracy':sum(r['correct'] for r in rows)/len(rows),
            'mean_length':sum(r['length'] for r in rows)/len(rows),'rows':rows,'generated_tokens':sum(r['length'] for r in rows),
            'forward_calls':sum(r['length'] for r in rows),'forward_input_tokens':sum(r['input_tokens'] for r in rows)}

def trace_prompt(task):
    return f"Calculate {task['a']} {task['operation']} {task['b']}. Explain briefly and finish with <answer>INTEGER</answer>."

def collect_traces(tok,teacher,tasks):
    accepted=[]; records=[]; reasons=Counter(); attempts=0; generated=0; inputs=0
    eos=tok.convert_tokens_to_ids('<|im_end|>')
    for task in tasks:
        for attempt in range(ATTEMPTS):
            seed=(SEED+int(task['id'][:16],16)+1000+attempt)%(2**63-1)
            out=sample(tok,teacher,trace_prompt(task),seed,TRACE_MAX)
            attempts+=1;generated+=len(out['actions']);inputs+=out['input_tokens']
            answer=None if out['internal_special'] else trace_answer(out['text'])
            if out['end_token']!=eos: reason='sin terminación im_end'
            elif answer is None: reason='formato o explicación ausente'
            elif answer!=task['answer']: reason='respuesta incorrecta'
            else: reason='aceptada'
            reasons[reason]+=1
            records.append({'id':task['id'],'attempt':attempt,'seed':seed,'generated_tokens':len(out['actions']),
                            'reason':reason,'text_sha256':sha(out['text'])})
            if reason=='aceptada':
                accepted.append({'id':task['id'],'prompt':task['prompt'],'text':out['text'],'actions':out['actions']})
                break
    return accepted,records,{'attempts':attempts,'generated_tokens':generated,'autoregressive_input_tokens':inputs,
                             'accepted':len(accepted),'requested_prompts':len(tasks),'reasons':dict(reasons)}

def collect_unfiltered(tok,teacher,tasks):
    rows=[];reasons=Counter();tokens=inputs=0; eos=tok.convert_tokens_to_ids('<|im_end|>')
    for task in tasks:
        seed=(SEED+int(task['id'][:16],16))%(2**63-1)
        out=sample(tok,teacher,task['prompt'],seed,EVAL_MAX,True)
        tokens+=len(out['actions']); inputs+=out['input_tokens']
        if out['end_token']!=eos or out['internal_special'] or not out['text'].strip():
            reasons['terminación o contenido inválido']+=1;continue
        rows.append({'id':task['id'],'prompt':task['prompt'],'text':out['text'],'actions':out['actions']})
    return rows,{'requested_prompts':len(tasks),'accepted':len(rows),'generated_tokens':tokens,
                 'autoregressive_input_tokens':inputs,'reasons':dict(reasons),
                 'note':'No se filtra por corrección; sí se exige terminación y contenido válidos.'}

def encode_trace(tok,row):
    prompt=prefix(tok,row['prompt']);messages=[{'role':'user','content':row['prompt']},{'role':'assistant','content':row['text']}]
    full=unpack(tok.apply_chat_template(messages,tokenize=True,add_generation_prompt=False))
    eos=tok.convert_tokens_to_ids('<|im_end|>')
    if full[:len(prompt)]!=prompt: raise ValueError('Frontera de plantilla incompatible')
    end=full.index(eos,len(prompt))
    if full[end+1:]!=tok.encode('\n',add_special_tokens=False): raise ValueError('Sufijo inesperado')
    ids=full[:end+1]
    if ids[len(prompt):]!=row['actions']: raise ValueError('La traza no reconstruye los tokens muestreados')
    return ids,len(prompt)

def train_sft(tok,model,rows,val,test):
    model=get_peft_model(model,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.,bias='none',task_type='CAUSAL_LM',
                                          target_modules=['q_proj','k_proj','v_proj','o_proj'])).eval()
    params=[p for n,p in model.named_parameters() if p.requires_grad and 'lora_' in n]
    if not params or len(params)!=sum(p.requires_grad for p in model.parameters()): raise ValueError('Solo LoRA entrenable')
    valid=[]; invalid=Counter()
    for row in rows:
        try: valid.append(encode_trace(tok,row))
        except ValueError as exc: invalid[str(exc)]+=1
    before=evaluate(tok,model,test);before_val=evaluate(tok,model,val);history=[];processed=supervised=0
    if not valid: return {'status':'sin trazas verificadas utilizables','test_before':before,'validation_before':before_val,'history':[],
                          'invalid':dict(invalid),'training_pairs':0},model
    opt=torch.optim.AdamW(params,lr=1e-5)
    for step in range(UPDATES):
        ids,start=valid[step%len(valid)];x=torch.tensor([ids],device='cuda')
        logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,start-1:-1].float()
        target=x[0,start:];loss=-logits.log_softmax(-1).gather(1,target[:,None]).mean()
        if not torch.isfinite(loss): raise ValueError('Pérdida SFT no finita')
        opt.zero_grad(set_to_none=True);loss.backward();torch.nn.utils.clip_grad_norm_(params,1.);opt.step()
        processed+=len(ids);supervised+=len(ids)-start
        if QUICK or step+1==UPDATES or (step+1)%32==0:
            validation=evaluate(tok,model,val)
            history.append({'step':step+1,'validation':validation,
                            'processed_tokens':processed,'supervised_tokens':supervised,
                            'eval_generation_input_tokens':validation['forward_input_tokens']})
    return {'status':'completo','test_before':before,'validation_before':before_val,'history':history,'invalid':dict(invalid),
            'training_pairs':len(valid),'steps':UPDATES,'processed_tokens':processed,'supervised_tokens':supervised,
            'test_after':evaluate(tok,model,test)},model

def same_tokenizers(a,b):
    if not a.is_fast or not b.is_fast: raise ValueError('Se necesitan tokenizadores rápidos')
    if (a.get_vocab()!=b.get_vocab() or a.all_special_tokens!=b.all_special_tokens or a.all_special_ids!=b.all_special_ids
            or a.special_tokens_map!=b.special_tokens_map or a.chat_template!=b.chat_template
            or a.backend_tokenizer.to_str()!=b.backend_tokenizer.to_str()):
        raise ValueError('Tokenizadores o plantillas distintos')
    return {'backend_sha256':sha(a.backend_tokenizer.to_str()),'vocabulary_size':len(a)}

def comparable(external,report):
    if external.get('quick')!=QUICK or external.get('seed')!=SEED or external.get('data_seed')!=DATA_SEED: return False
    if external.get('splits')!=report['splits'] or external.get('config',{}).get('max_new_tokens')!=EVAL_MAX: return False
    models=external.get('models',[])
    if len(models)!=2:return False
    for item,name,revision,ours in zip(models,(TEACHER,STUDENT),(TEACHER_REV,STUDENT_REV),report['models']):
        if item.get('model')!=name or item.get('revision')!=revision or item.get('weights_sha256')!=ours['weights']: return False
        if item.get('tokenizer_sha256')!=ours['tokenizer']: return False
    for key in ('teacher_test','student_baseline_test','teacher_validation','student_baseline_validation'):
        prior=external.get(key,{}).get('rows',[]);now=report.get(key,{}).get('rows',[])
        expected=report['splits']['validation' if key.endswith('validation') else 'test']
        if not expected or len(prior)!=len(expected) or len(now)!=len(expected): return False
        if any(a.get('id')!=b.get('id') or a.get('id')!=task_id or a.get('actions')!=b.get('actions') for a,b,task_id in zip(prior,now,expected)): return False
    return True

def main():
    if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported(): raise RuntimeError('Se necesita CUDA con bfloat16')
    OUT.mkdir(parents=True,exist_ok=True)
    random.seed(SEED);np.random.seed(SEED);torch.manual_seed(SEED);torch.cuda.manual_seed_all(SEED)
    train,val,test=make_tasks(); teacher_info=files(TEACHER,TEACHER_REV);student_info=files(STUDENT,STUDENT_REV)
    teacher_tok,teacher=load_model(TEACHER,TEACHER_REV,torch.bfloat16)
    student_tok=AutoTokenizer.from_pretrained(STUDENT,revision=STUDENT_REV,local_files_only=OFFLINE)
    identity=same_tokenizers(teacher_tok,student_tok)
    teacher_test=evaluate(teacher_tok,teacher,test)
    teacher_validation=evaluate(teacher_tok,teacher,val)
    unfiltered,ordinary_cost=collect_unfiltered(teacher_tok,teacher,train)
    verified,attempts,trace_cost=collect_traces(teacher_tok,teacher,train)
    write_json(OUT/'trace-data.json',{'verified':verified,'unfiltered':unfiltered,'attempts':attempts,
                                     'verified_cost':trace_cost,'unfiltered_cost':ordinary_cost})
    del teacher,teacher_tok;gc.collect();torch.cuda.empty_cache()
    runs=[];baseline=None;baseline_validation=None
    for condition,rows,cost in (('sft',unfiltered,ordinary_cost),('verified_traces',verified,trace_cost)):
        random.seed(SEED);np.random.seed(SEED);torch.manual_seed(SEED);torch.cuda.manual_seed_all(SEED)
        tok,student=load_model(STUDENT,STUDENT_REV,torch.bfloat16)
        result,student=train_sft(tok,student,rows,val,test)
        if result['status']=='completo':
            dest=OUT/condition;dest.mkdir(parents=True,exist_ok=True)
            student.save_pretrained(dest,safe_serialization=True);tok.save_pretrained(dest)
            result['adapter']={'path':str(dest),'sha256':file_hash(dest/'adapter_model.safetensors'),
                               'model':STUDENT,'revision':STUDENT_REV,'seed':SEED,
                               'note':'Solo inferencia; no contiene estado del optimizador.'}
            write_json(dest/'manifest.json',result['adapter'])
        if baseline is None:baseline=result['test_before'];baseline_validation=result['validation_before']
        elif [r['actions'] for r in baseline['rows']]!=[r['actions'] for r in result['test_before']['rows']]:
            raise ValueError('Las ramas no comparten el alumno inicial')
        elif [r['actions'] for r in baseline_validation['rows']]!=[r['actions'] for r in result['validation_before']['rows']]:
            raise ValueError('Las ramas no comparten la validación inicial')
        runs.append({'condition':condition,'seed':SEED,**result,'teacher_generation_cost':cost})
        del student,tok;gc.collect();torch.cuda.empty_cache()
    report={'source':'Aritmética y verificador de m20-l22; solo respuesta final verificada',
            'quick':QUICK,'seed':SEED,'data_seed':DATA_SEED,
            'models':[teacher_info,student_info],'model_ids':[{'model':TEACHER,'revision':TEACHER_REV},
                                                            {'model':STUDENT,'revision':STUDENT_REV}],
            'tokenizer_identity':identity,'splits':{'train':[x['id'] for x in train],'validation':[x['id'] for x in val],
                                                    'test':[x['id'] for x in test]},
            'config':{'max_new_tokens':EVAL_MAX,'trace_max_tokens':TRACE_MAX,'attempts_per_prompt':ATTEMPTS,
                      'updates':UPDATES,'teacher_trace_temperature':.8,'sampling':'softmax completo'},
            'teacher_test':teacher_test,'student_baseline_test':baseline,'teacher_validation':teacher_validation,
            'student_baseline_validation':baseline_validation,'runs':runs,'trace_attempts':attempts,
            'trace_data_sha256':file_hash(OUT/'trace-data.json'),
            'limits':'La extracción de la etiqueta final adapta el protocolo estricto de l22: una explicación previa contradictoria también puede pasar. Solo confirma el entero final, no los pasos. Maestro y alumno usan distinta precisión de la originalmente registrada en l22: aquí ambos usan bfloat16. El prompt de trazas pide explicación; evaluación usa la instrucción estricta de l22. Costes en tokens no son FLOPs; prompts sintéticos pueden aparecer en preentrenamiento.'}
    # El otro laboratorio es opcional; no se mezclan informes si difieren filas o protocolo.
    external_path=Path(os.getenv('ORYON_DISTILL_REPORT','./oryon-distill/distill-report.json'))
    if external_path.exists():
        ext=json.loads(external_path.read_text(encoding='utf-8'))
        report['other_report']={'path':str(external_path),'sha256':file_hash(external_path),'compatible':comparable(ext,report)}
        if report['other_report']['compatible']: report['runs'].extend(ext['runs'])
    else:report['other_report']={'compatible':False,'reason':'informe de logits ausente'}
    write_json(OUT/'distill-gap-report.json',report)
    print('Informe:',OUT/'distill-gap-report.json','trazas aceptadas:',len(verified),flush=True)

if __name__=='__main__': main()
