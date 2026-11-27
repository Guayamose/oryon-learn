"""Reconstruye la campaña prospectiva GSM8K, sin inferencia ni nuevas etiquetas."""
import argparse
import json
import math
import random
from pathlib import Path
from types import SimpleNamespace
from transformers import AutoTokenizer

import star_local as star
import star_vllm_phases as runner

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--model-path',required=True)
    ap.add_argument('--train-records',required=True);ap.add_argument('--test-samples',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args()
    root=Path(args.run);base=Path(args.model_path);protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    expected={'family':'gsm8k','pilot':False,'backend':'vllm','revision':star.REV,'model_sha256':runner.MODEL_SHA,
              'train_count':300,'test_count':200,'rounds':3,'samples_per_problem':8,'rationalization_attempts':1,
              'examples_per_problem':2,'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,
              'max_new_tokens':256,'seed_rule':runner.SEED_RULE,'seed_base':1000000,'groups_per_batch':4,
              'max_num_seqs':32,'max_model_len':1024,'kv_cache_mib':512,'gpu_memory_utilization':.35,'eager':False,
              'train_sha256':star.digest(args.train_records),'test_sha256':star.digest(args.test_samples),
              'generator_sha256':star.digest(runner.__file__),'training_code_sha256':star.digest(star.__file__),
              'extractor_sha256':star.digest(runner.extractor.__file__),'extractor_helper_sha256':star.digest(runner.extractor_helper.__file__)}
    if any(protocol.get(k)!=v for k,v in expected.items()) or base.name!=star.REV or star.digest(base/'model.safetensors')!=runner.MODEL_SHA:
        raise ValueError('Protocolo, fuentes o base incompatibles')
    metadata_names=('config.json','generation_config.json','tokenizer.json','tokenizer_config.json','vocab.json','merges.txt')
    if protocol['model_metadata_sha256']!={name:star.digest(base/name) for name in metadata_names}:
        raise ValueError('Metadatos o tokenizador alterados')
    opts=SimpleNamespace(family='gsm8k',pilot=False,train_records=args.train_records,test_samples=args.test_samples)
    train,test=runner.load_rows(opts);tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    costs={'primary_train_samples':0,'primary_train_tokens':0,'rationalizations':0,'rationalization_tokens':0,
           'internal_test_samples':0,'internal_test_tokens':0,'train_seconds':0.,'rationalization_seconds':0.,
           'internal_test_seconds':0.,'sft_seconds':0.};hashes={};rounds=[]
    for round_id in range(4):
        rows=[]
        for i,item in enumerate(test):
            path=root/f'test-{round_id}-{i:04d}.json';row=json.loads(path.read_text(encoding='utf8'))
            runner.validate_group(row,'gsm8k',item,round_id,'test',i,tok);rows.append(row);hashes[path.name]=star.digest(path)
            costs['internal_test_samples']+=8;costs['internal_test_tokens']+=sum(x['tokens_out'] for x in row['samples'])
            costs['internal_test_seconds']+=row['seconds']
        p1=[];p8=[];unknown=0
        for row in rows:
            correct=sum(x['correct']==1 for x in row['samples']);unknown+=sum(x['correct'] is None for x in row['samples'])
            p1.append(correct/8);p8.append(int(correct>0))
        rng=random.Random(73);summary={}
        for name,values in [('pass1',p1),('pass8',p8)]:
            boot=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(2000))
            summary[name]={'mean':sum(values)/len(values),'bootstrap_95':[boot[49],boot[1949]]}
        summary['unknown']=unknown
        if summary!=json.loads((root/f'summary-{round_id}.json').read_text(encoding='utf8')):
            raise ValueError('Resumen de ronda no reproducible')
        if round_id==3:continue
        rational_count=0
        for i,item in enumerate(train):
            path=root/f'train-{round_id}-{i:04d}.json';row=json.loads(path.read_text(encoding='utf8'))
            runner.validate_group(row,'gsm8k',item,round_id,'train',i,tok);hashes[path.name]=star.digest(path)
            costs['primary_train_samples']+=8;costs['primary_train_tokens']+=sum(x['tokens_out'] for x in row['samples'])
            costs['rationalizations']+=len(row['rationalizations']);rational_count+=len(row['rationalizations'])
            costs['rationalization_tokens']+=sum(x['tokens_out'] for x in row['rationalizations'])
            costs['train_seconds']+=row['seconds'];costs['rationalization_seconds']+=row['rationalization_seconds']
        examples=star.build_dataset(root,round_id,len(train))
        if examples!=json.loads((root/f'training-{round_id}.json').read_text(encoding='utf8')):
            raise ValueError('Filtrado o deduplicación incompatibles')
        adapter=runner.validate_adapter(root,round_id+1,'gsm8k')
        complete=json.loads((adapter/'completed.json').read_text(encoding='utf8'))
        costs['sft_seconds']+=complete['seconds']
        rounds.append({'round':round_id,'sft_examples':len(examples),'rationalizations':rational_count,
                       'examples_sha256':star.digest(root/f'training-{round_id}.json'),
                       'adapter_sha256':complete['adapter_sha256']})
    if costs['primary_train_samples']!=7200 or costs['internal_test_samples']!=6400 or len(hashes)!=1700:
        raise ValueError('Presupuesto incompleto')
    timings=[]
    for path in sorted((root/'phase-timings').glob('*.json')):
        row=json.loads(path.read_text(encoding='utf8'))
        if (row.get('action') not in ('generate-round','train') or not isinstance(row.get('wall_seconds'),(int,float)) or
            not math.isfinite(row['wall_seconds']) or row['wall_seconds']<0 or not isinstance(row.get('completed'),bool)):
            raise ValueError('Tiempo de fase inválido')
        timings.append({'file':path.name,'sha256':star.digest(path),**row})
    expected_phases={('generate-round',r) for r in range(4)}|{('train',r) for r in range(3)}
    if not expected_phases.issubset({(x['action'],x['round']) for x in timings if x['completed']}):
        raise ValueError('Faltan tiempos de fases completas')
    report={'scope':'Trazas y respuestas numéricas; no certifica cada paso de razonamiento.',
            'rounds':rounds,'costs':costs,'group_sha256':hashes,'protocol_sha256':star.digest(root/'protocol.json'),
            'summary_sha256':{str(r):star.digest(root/f'summary-{r}.json') for r in range(4)},
            'recorded_phase_wall_seconds':sum(x['wall_seconds'] for x in timings),'phase_timings':timings,
            'timing_note':'Incluye CPU y carga; se solapa con costes de generación y SFT. Una terminación forzada puede no dejar tiempo.',
            'auditor_sha256':star.digest(__file__)}
    out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print('GSM8K auditado: 7200 primarias y 6400 respuestas de evaluación interna')

if __name__=='__main__':main()
