"""Juez local emparejado SFT/DPO en desarrollo; no son anotaciones humanas."""
import argparse
import hashlib
import json
import os
import re
import urllib.request
from pathlib import Path

import numpy as np

MODEL='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
REV='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
SHARDS=['dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
        '539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a']
parser=argparse.ArgumentParser()
parser.add_argument('--baseline',type=Path,required=True)
parser.add_argument('--result',type=Path,required=True)
parser.add_argument('--dev',type=Path,required=True)
parser.add_argument('--out',type=Path,required=True)
parser.add_argument('--url',default='http://127.0.0.1:11441/v1/chat/completions')
args=parser.parse_args()
args.out.mkdir(parents=True,exist_ok=True)
sha=lambda path:hashlib.sha256(path.read_bytes()).hexdigest()
baseline=json.loads(args.baseline.read_text(encoding='utf8'))
result=json.loads(args.result.read_text(encoding='utf8'))
dev=json.loads(args.dev.read_text(encoding='utf8'))
if result['provenance'].get('baseline_sha256')!=sha(args.baseline):
    raise ValueError('El resultado no identifica esta línea base SFT')
if len(baseline)!=len(result['dev']) or len(baseline)!=len(dev):
    raise ValueError('Cantidades de avisos distintas')
if any((a['id'],a['group'])!=(b['id'],b['group']) or a['id']!=q['id']
       for a,b,q in zip(baseline,result['dev'],dev)):
    raise ValueError('Las evaluaciones no están alineadas')
manifest={'model':MODEL,'revision':REV,'shards_sha256':SHARDS,'server_version':'llama.cpp b9354',
          'url':args.url,'baseline_sha256':sha(args.baseline),'result_sha256':sha(args.result),
          'dev_sha256':sha(args.dev),'script_sha256':sha(Path(__file__)),'beta':result['beta'],
          'decoding':{'temperature':0,'max_tokens':4},'seed_bootstrap':0,'bootstrap':10000,
          'scope':'desarrollo tras seleccionar beta; jueces automáticos no son anotaciones humanas'}
manifest_path=args.out/'manifest.json'
if manifest_path.exists() and json.loads(manifest_path.read_text(encoding='utf8'))!=manifest:
    raise ValueError('El manifiesto de juez no coincide')
partial=args.out/'pairs.jsonl'
if partial.exists() and not manifest_path.exists():raise ValueError('Falta manifiesto del parcial')
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
rows=[]
if partial.exists():
    with partial.open(encoding='utf8') as file:
        for line in file:
            if not line.endswith('\n'):raise ValueError('Última línea incompleta en juez')
            rows.append(json.loads(line))
if len(rows)>len(dev) or any(row['id']!=dev[i]['id'] or row['group']!=baseline[i]['group']
                             for i,row in enumerate(rows)):
    raise ValueError('El parcial no coincide con el orden de desarrollo')

def ask(prompt,first,second):
    content=(prompt+'\n\nCompare two candidate answers. Which is more correct? '
             'Reply with only A or B.\nA: '+first+'\nB: '+second)
    body=json.dumps({'model':MODEL,'messages':[{'role':'user','content':content}],
                     'temperature':0,'max_tokens':4}).encode('utf8')
    request=urllib.request.Request(args.url,data=body,headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(request,timeout=600) as response:payload=json.load(response)
    if payload.get('model')!=MODEL:raise ValueError('El servidor respondió con otro alias')
    text=payload['choices'][0]['message']['content'].strip()
    return text,text.upper() if re.fullmatch('[AB]',text,re.IGNORECASE) else None

for i in range(len(rows),len(dev)):
    initial,adjusted,question=baseline[i],result['dev'][i],dev[i]
    if initial['answer']==adjusted['answer']:
        forward=reverse=None;win=.5
    else:
        forward,a=ask(question['prompt'],initial['answer'],adjusted['answer'])
        reverse,b=ask(question['prompt'],adjusted['answer'],initial['answer'])
        win=int(a=='B') if a and b and (a=='B')==(b=='A') else None
    row={'id':question['id'],'group':initial['group'],'win':win,'forward':forward,'reverse':reverse,
         'sft_answer':initial['answer'],'dpo_answer':adjusted['answer'],
         'verified_difference':adjusted['correct']-initial['correct']}
    with partial.open('a',encoding='utf8') as file:
        file.write(json.dumps(row,ensure_ascii=False)+'\n');file.flush();os.fsync(file.fileno())
    rows.append(row)
    if i%25==0:print('juez',i,'/',len(dev),flush=True)

valid=[row for row in rows if row['win'] is not None]
groups=sorted({row['group'] for row in rows})
totals=np.array([sum(row['win'] for row in valid if row['group']==group) for group in groups])
counts=np.array([sum(row['group']==group for row in valid) for group in groups])
sample=np.random.default_rng(0).integers(0,len(groups),(10000,len(groups)))
denominator=counts[sample].sum(1)
ratios=totals[sample].sum(1)[denominator>0]/denominator[denominator>0]
comparable=[row for row in valid if row['win'] in (0,1) and row['verified_difference']!=0]
summary={'n':len(rows),'identical':sum(row['forward'] is None and row['reverse'] is None for row in rows),
         'resolved':len(valid),'unresolved':len(rows)-len(valid),
         'dpo_win_ties_half':float(np.mean([row['win'] for row in valid])) if valid else None,
         'ci95_group_bootstrap':np.percentile(ratios,[2.5,97.5]).tolist() if len(ratios) else None,
         'bootstrap_valid':len(ratios),'groups':len(groups),
         'verified_comparable':len(comparable),
         'judge_agreement_with_verifier':float(np.mean([row['win']==(row['verified_difference']>0)
                                                        for row in comparable])) if comparable else None}
path=args.out/'result.json'
temporary=path.with_suffix('.json.tmp')
with temporary.open('w',encoding='utf8') as file:
    json.dump({'manifest':manifest,'summary':summary,'rows':rows},file,ensure_ascii=False,indent=2)
    file.flush();os.fsync(file.fileno())
os.replace(temporary,path)
print(json.dumps(summary,ensure_ascii=False,indent=2),flush=True)
