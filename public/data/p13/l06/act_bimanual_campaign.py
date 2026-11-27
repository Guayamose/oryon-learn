"""Entrena secuencialmente el factorial bimanual acordado; no evalúa ni duplica modelos."""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

p=argparse.ArgumentParser();p.add_argument('--transfer',required=True);p.add_argument('--insertion',required=True)
p.add_argument('--script',required=True);p.add_argument('--out',required=True);p.add_argument('--validate-only',action='store_true');args=p.parse_args()
script=Path(args.script).resolve();out=Path(args.out).resolve();out.mkdir(parents=True,exist_ok=True)
roots={'transferencia':Path(args.transfer).resolve(),'insercion':Path(args.insertion).resolve()}
fingerprints={}
for task,root in roots.items():
 files=sorted(p for p in root.rglob('*') if p.is_file() and (p.suffix=='.parquet' or p.name in ('info.json','atlas_procedencia.jsonl')))
 if not files:raise ValueError(f'Faltan datos de {task}')
 hashes={}
 for f in files:
  with f.open('rb') as stream:hashes[str(f)]=hashlib.file_digest(stream,'sha256').hexdigest()
 fingerprints[task]=hashes
for task in ('transferencia','insercion'):
 for chunk in (20,50,100):
  for seed in (0,1):
   label='transfer' if task=='transferencia' else 'insertion'
   ck=out/f'act-{label}-k{chunk}-s{seed}.pt'; manifest=Path(str(ck)+'.manifest.json');log=Path(str(ck)+'.campaign.log')
   if ck.exists():
    if not manifest.exists():raise ValueError(f'Checkpoint sin manifiesto {ck}')
    m=json.loads(manifest.read_text(encoding='utf-8'));c=m['contract']
    with ck.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
    expected={'task':task,'train_episodes':50,'chunk':chunk,'seed':seed,'target_steps':12500,'batch':8,'lr':1e-4,'beta':.1,'hidden':128,'latent':16,'layers':2,'subset_seed':None,'pool_limit':None}
    if digest!=m['sha256'] or c['datasets']!=fingerprints[task] or any(c[k]!=v for k,v in expected.items()):raise ValueError(f'Checkpoint incompatible {ck}')
    print('Reutilizado',ck.name,flush=True);continue
   if args.validate_only:
    print('Pendiente',ck.name,'reanudable',Path(str(ck)+'.resume.pt').exists(),flush=True);continue
   command=[sys.executable,'-u',str(script),'train','--task',task,'--data',str(roots[task]),'--out',str(ck),
            '--train-episodes','50','--chunk',str(chunk),'--steps','12500','--batch','8','--seed',str(seed),'--save-every','1000']
   if Path(str(ck)+'.resume.pt').exists():command.append('--resume')
   print('Iniciado',ck.name,flush=True)
   with log.open('a',encoding='utf-8') as f:subprocess.run(command,stdout=f,stderr=subprocess.STDOUT,env=os.environ,check=True)
   if not ck.exists():print('Pausa segura',ck.name,flush=True);sys.exit(0)
   print('Finalizado',ck.name,flush=True)
