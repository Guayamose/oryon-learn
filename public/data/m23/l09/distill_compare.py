"""Reutiliza trazas Qwen 1.5B publicadas y compara contra la tercera ronda STaR."""
import argparse
import gzip
import hashlib
import json
import random
from pathlib import Path
import torch
from transformers import AutoTokenizer
from answer_extract_v2 import extract
import star_local as star

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--model-path',required=True);ap.add_argument('--teacher-samples',required=True)
    ap.add_argument('--star-output',required=True);ap.add_argument('--test-samples',required=True)
    ap.add_argument('--teacher-pool',help='Candidatos preparados antes de conocer el tamaño STaR, opcional')
    ap.add_argument('--train-only',action='store_true',help='Ajusta el alumno docente y deja la evaluación para otro proceso')
    ap.add_argument('--output',required=True)
    args=ap.parse_args()
    base=Path(args.model_path); run=Path(args.star_output); out=Path(args.output)
    if base.name!=star.REV:ap.error('Revisión de alumno incorrecta')
    protocol=json.loads((run/'protocol.json').read_text(encoding='utf8'))
    if protocol.get('backend')=='vllm' and not args.train_only:
        raise ValueError('Esta comparación genera la evaluación con Transformers; una campaña STaR vLLM requiere evaluación docente vLLM separada')
    if protocol['rounds']!=3 or protocol['train_count']!=300 or protocol['test_count']!=200:
        raise ValueError('La comparación completa requiere la campaña STaR completa')
    if star.digest(args.test_samples)!=protocol['test_sha256']:
        raise ValueError('La prueba no coincide con STaR')
    teacher_root=Path(args.teacher_samples).parent
    teacher_protocol=json.loads((teacher_root/'protocol.json').read_text(encoding='utf8'))
    teacher_completed=json.loads((teacher_root/'completed.json').read_text(encoding='utf8'))
    if teacher_protocol['model_revision']!='ad9f0ae0864d7fbcd1cd905e3c6c5b069cc8b562' or teacher_protocol['count']!=300:
        raise ValueError('Se requiere la campaña completa del profesor de razonamiento fijado')
    if teacher_protocol['data_sha256']!=protocol['train_sha256']:
        raise ValueError('El profesor y STaR no usaron los mismos datos de entrenamiento')
    if star.digest(args.teacher_samples)!=teacher_completed['teacher_sha256']:
        raise ValueError('El corpus del profesor no coincide con la campaña terminada')
    student=json.loads((run/'training-2.json').read_text(encoding='utf8'))
    count=len(student)
    if not count:raise ValueError('Sin ejemplos STaR de la última ronda')
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token
    with gzip.open(args.teacher_samples,'rt',encoding='utf8') as f:rows=[json.loads(s) for s in f if s.strip()]
    expected={(i,j) for i in range(300) for j in range(teacher_protocol['samples'])}
    if len(rows)!=len(expected) or {(row['problem'],row['sample']) for row in rows}!=expected:
        raise ValueError('Muestras del profesor incompletas o duplicadas')
    seen={};pool=[];unknown=0;too_long=0
    for row in rows:
        if row['problem']>=300:continue
        answer=extract(row['text'],truncated=row['truncated'])
        if answer is None: unknown+=1;continue
        message={'role':'user','content':star.prompt(row['question'])}
        ids=tok.apply_chat_template([message,{'role':'assistant','content':row['text']}],tokenize=True,return_dict=False)
        if len(ids)>768:too_long+=1;continue
        key=' '.join(row['text'].lower().split());prev=seen.setdefault(row['problem'],set())
        if answer!=row['reference'] or key in prev or len(prev)>=2:continue
        prev.add(key)
        pool.append({'problem':row['problem'],'question':row['question'],'text':row['text']})
    if len(pool)<count:raise ValueError(f'Profesor tiene {len(pool)} ejemplos y STaR {count}; no hay igualdad de tamaño')
    prepared_pool_hash=None
    if args.teacher_pool:
        prepared=Path(args.teacher_pool);pool_manifest=json.loads((prepared.parent/'pool-manifest.json').read_text(encoding='utf8'))
        prepared_pool_hash=star.digest(prepared)
        if (prepared_pool_hash!=pool_manifest.get('pool_sha256') or
            pool_manifest.get('teacher_sha256')!=star.digest(args.teacher_samples) or
            pool_manifest.get('tokenizer_sha256')!=star.digest(base/'tokenizer.json') or
            json.loads(prepared.read_text(encoding='utf8'))!=pool):
            raise ValueError('Candidatos preparados no coinciden con el filtrado reproducido')
    rng=random.Random(91);examples=rng.sample(pool,count)
    out.mkdir(parents=True,exist_ok=True)
    meta={'teacher_sha256':star.digest(args.teacher_samples),'teacher_protocol_sha256':star.digest(teacher_root/'protocol.json'),
          'star_protocol_sha256':star.digest(run/'protocol.json'),
          'examples':count,'teacher_pool':len(pool),'teacher_unknown':unknown,'teacher_over_768_tokens':too_long,'selection_seed':91,
          'prepared_pool_sha256':prepared_pool_hash,
          'code_sha256':star.digest(__file__)}
    manifest=out/'protocol.json'
    if manifest.exists() and json.loads(manifest.read_text(encoding='utf8'))!=meta:raise ValueError('Protocolo distinto')
    if not manifest.exists():star.save_json(manifest,meta)
    star.save_json(out/'teacher_training.json',examples)
    adapter=out/'teacher_adapter'
    if not (adapter/'completed.json').exists():star.train(base,tok,examples,adapter,seed=44)
    if args.train_only:
        print('Alumno docente ajustado; evaluación pendiente en el backend correspondiente',flush=True)
        return
    tok.padding_side='left'
    with gzip.open(args.test_samples,'rt',encoding='utf8') as f:
        raw=[json.loads(s) for s in f if s.strip()]
    test=[{'question':r['pregunta'],'reference':r['referencia']} for r in raw if r['problema']<200 and r['muestra']==0]
    if len(test)!=200:raise ValueError('Problemas de prueba incompletos')
    model=star.load_model(base,adapter)
    star.generate(model,tok,test,out,3,'test');star.summarize(out,3,200)
    del model;torch.cuda.empty_cache()
    left=[json.loads((run/f'test-3-{i:04d}.json').read_text(encoding='utf8')) for i in range(200)]
    right=[json.loads((out/f'test-3-{i:04d}.json').read_text(encoding='utf8')) for i in range(200)]
    result={}
    for k in (1,8):
        differences=[]
        for a,b in zip(left,right):
            ca=sum(s['correct']==1 for s in a['samples']);cb=sum(s['correct']==1 for s in b['samples'])
            differences.append((cb-ca)/8 if k==1 else int(cb>0)-int(ca>0))
        rng=random.Random(73)
        boot=sorted(sum(rng.choice(differences) for _ in differences)/len(differences) for _ in range(2000))
        result[f'pass{k}_teacher_minus_star']={'mean':sum(differences)/len(differences),
                                               'bootstrap_95':[boot[49],boot[1949]]}
    length_difference=[sum(x['tokens_out'] for x in b['samples'])/8-
                       sum(x['tokens_out'] for x in a['samples'])/8 for a,b in zip(left,right)]
    rng=random.Random(73)
    boot=sorted(sum(rng.choice(length_difference) for _ in length_difference)/len(length_difference) for _ in range(2000))
    result['mean_tokens_teacher_minus_star']={'mean':sum(length_difference)/len(length_difference),
                                               'bootstrap_95':[boot[49],boot[1949]]}
    teacher_generation=sum(float(r.get('seconds',0)) for r in rows if r['problem']<300)
    if any('seconds' not in r for r in rows if r['problem']<300):
        raise ValueError('Falta tiempo de generación del profesor')
    star_generation=0.
    for round_id in range(3):
        for problem in range(300):
            row=json.loads((run/f'train-{round_id}-{problem:04d}.json').read_text(encoding='utf8'))
            star_generation+=row['generation_seconds']+row['rationalization_seconds']
    star_training=sum(json.loads((run/f'adapter-{i}'/'completed.json').read_text(encoding='utf8'))['seconds'] for i in (1,2,3))
    teacher_training=json.loads((adapter/'completed.json').read_text(encoding='utf8'))['seconds']
    result['wall_seconds']={'star_generation_train_only':star_generation,'star_training':star_training,
                            'teacher_generation_train_only':teacher_generation,'teacher_training':teacher_training,
                            'warning':'Tiempo de pared bajo concurrencia; no mide uso exclusivo de GPU. La evaluación se registra aparte.'}
    star.save_json(out/'paired_comparison.json',result)
    print(json.dumps(result,indent=2),flush=True)

if __name__=='__main__':main()
