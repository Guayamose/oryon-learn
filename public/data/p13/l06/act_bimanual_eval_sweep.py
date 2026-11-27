"""Evalúa checkpoints bimanuales terminados en CPU; cada episodio sigue independiente."""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

p=argparse.ArgumentParser();p.add_argument('--models',required=True);p.add_argument('--eval-script',required=True)
p.add_argument('--batch',type=int,default=4);p.add_argument('--episodes',type=int,default=100);args=p.parse_args()
folder=Path(args.models).resolve();script=Path(args.eval_script).resolve()
for task,label in [('transferencia','transfer'),('insercion','insertion')]:
 for chunk in (20,50,100):
  for seed in (0,1):
   ck=folder/f'act-{label}-k{chunk}-s{seed}.pt';manifest=Path(str(ck)+'.manifest.json')
   if not ck.exists():print('Aún no existe',ck.name,flush=True);continue
   if not manifest.exists():raise ValueError(f'Falta manifiesto de {ck}')
   info=json.loads(manifest.read_text(encoding='utf-8'));c=info['contract']
   with ck.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
   if digest!=info['sha256'] or c['task']!=task or c['chunk']!=chunk or c['seed']!=seed or c['target_steps']!=12500:raise ValueError(f'Checkpoint incompatible {ck}')
   for mode in ('open','ensemble'):
    out=folder/f'act-{label}-k{chunk}-s{seed}.cpu-batch{args.batch}.{mode}.json'
    if out.exists():
     d=json.loads(out.read_text(encoding='utf-8'));contract=d['contract'];records=d['records']
     if (contract['checkpoint_sha256']!=digest or contract['task']!=task or contract['batch']!=args.batch or
         contract['ensemble']!=(mode=='ensemble') or contract['device_type']!='cpu' or contract['eval_seed']!=20000 or
         contract['episodes']!=args.episodes or [e['seed'] for e in records]!=list(range(20000,20000+args.episodes))):
      raise ValueError(f'Resultado incompatible {out}')
     print('Resultado existente',out.name,flush=True);continue
    cmd=[sys.executable,'-u',str(script),'--task',task,'--checkpoint',str(ck),'--out',str(out),
         '--episodes',str(args.episodes),'--batch',str(args.batch),'--eval-seed','20000','--device','cpu']
    if mode=='ensemble':cmd.append('--ensemble')
    log=Path(str(out)+'.sweep.log')
    print('Evaluación iniciada',out.name,flush=True)
    with log.open('a',encoding='utf-8') as f:subprocess.run(cmd,stdout=f,stderr=subprocess.STDOUT,env=os.environ,check=True)
    if not out.exists():print('Pausa segura',out.name,flush=True);sys.exit(0)
    print('Evaluación terminada',out.name,flush=True)
