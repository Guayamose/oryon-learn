"""Audita el corpus docente íntegro y sus archivos por problema sin cargar modelos."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
import math
from pathlib import Path

import answer_extract_v2 as extractor
import train_generate_fast as extractor_helper

REV='ad9f0ae0864d7fbcd1cd905e3c6c5b069cc8b562'
MODEL_SHA='58858233513d76b8703e72eed6ce16807b523328188e13329257fb9594462945'
TRAIN_SHA='52c3f48b4b2c914768a55b9a116fb12b684d5ffc055651282668e1724b5816bb'


def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()


def check_row(row, problem, sample, question, reference):
    if (row.get('problem'),row.get('sample'),row.get('question'),row.get('reference')) != (problem,sample,question,reference):
        raise ValueError('Identidad de muestra incompatible')
    if not isinstance(row.get('text'),str) or not isinstance(row.get('truncated'),bool):
        raise ValueError('Texto o truncación incompatibles')
    if any(not isinstance(row.get(k),int) or row[k]<0 for k in ('tokens_in','tokens_out')):
        raise ValueError('Coste de tokens incompatible')
    if not isinstance(row.get('seconds'),(int,float)) or not math.isfinite(row['seconds']) or row['seconds']<0:
        raise ValueError('Tiempo incompatible')
    if extractor.extract(row['text'],truncated=row['truncated'])!=row.get('answer'):
        raise ValueError('Extracción distinta de la registrada')


def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--train-records',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args()
    root=Path(args.run);data=Path(args.train_records)
    p=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    required={'model_revision':REV,'model_sha256':MODEL_SHA,'data_sha256':TRAIN_SHA,'count':300,'samples':8,
              'max_tokens':1024,'temperature':.6,'top_p':.95,'top_k':-1,'backend':'vllm',
              'vllm':'0.26.0+cu129','kv_cache_mib':512,'max_model_length':2048,
              'gpu_memory_utilization':.3,'eager':True,'enable_prefix_caching':True,
              'seed_rule':'5100000 + problem*1000; n muestras por llamada',
              'code_sha256':digest(Path(__file__).with_name('generate_reasoning_teacher_vllm.py')),
              'extractor_sha256':digest(Path(extractor.__file__)),
              'extractor_helper_sha256':digest(Path(extractor_helper.__file__))}
    if digest(data)!=TRAIN_SHA or any(p.get(k)!=v for k,v in required.items()):
        raise ValueError('Protocolo o datos docentes incompatibles')
    completed=json.loads((root/'completed.json').read_text(encoding='utf8'))
    corpus=root/'teacher.jsonl.gz'
    if digest(corpus)!=completed['teacher_sha256']:raise ValueError('Hash de corpus incompatible')
    problems=json.loads(data.read_text(encoding='utf8'))[:300]
    if len(problems)!=300:raise ValueError('Faltan problemas fuente')
    counters=Counter();hashes=[];group_seconds=0.;input_tokens=0;output_tokens=0
    with gzip.open(corpus,'rt',encoding='utf8') as stream:
        for i,problem in enumerate(problems):
            path=root/f'problem-{i:04d}.json';rows=json.loads(path.read_text(encoding='utf8'))
            if len(rows)!=8:raise ValueError('Grupo incompleto')
            reference=extractor.extract(problem['answer'])
            if reference is None:raise ValueError('Referencia no extraída')
            for j,row in enumerate(rows):
                check_row(row,i,j,problem['question'],reference)
                line=stream.readline()
                if not line or json.loads(line)!=row:raise ValueError('Corpus y archivo por problema difieren')
                counters['muestras']+=1;counters['extraidas']+=row['answer'] is not None
                counters['correctas_extraidas']+=row['answer']==reference
                counters['truncadas']+=row['truncated']
                input_tokens+=row['tokens_in'];output_tokens+=row['tokens_out'];group_seconds+=row['seconds']
            hashes.append(digest(path))
        if stream.readline():raise ValueError('Muestras adicionales en el corpus')
    output={'counts':dict(counters),'input_tokens':input_tokens,'output_tokens':output_tokens,
            'generation_wall_seconds_as_recorded':group_seconds,
            'timing_note':'El tiempo de grupo se reparte entre sus ocho muestras; es pared bajo concurrencia.',
            'protocol_sha256':digest(root/'protocol.json'),'completed_sha256':digest(root/'completed.json'),
            'corpus_sha256':digest(corpus),'problem_sha256':hashes,
            'audit_code_sha256':digest(Path(__file__)),
            'scope':'Comprueba identificación, extracción y procedencia; un resultado numérico correcto no certifica el razonamiento intermedio.'}
    Path(args.output).write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
    print('Auditadas 300 preguntas × 8 muestras docentes')


if __name__=='__main__':main()
