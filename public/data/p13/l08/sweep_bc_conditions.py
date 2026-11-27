"""Evalúa checkpoints BC por condición OOD, en procesos separados y reanudables."""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

p=argparse.ArgumentParser();p.add_argument('--data',nargs='+',required=True);p.add_argument('--models',required=True)
p.add_argument('--eval-script',required=True);p.add_argument('--sizes',nargs='+',type=int,default=[10,25,50,100,200])
p.add_argument('--seeds',nargs='+',type=int,default=[0,1,2]);p.add_argument('--conditions',nargs='+',default=['position','light','object','push'])
p.add_argument('--episodes',type=int,default=100);p.add_argument('--eval-seed',type=int,default=20000);p.add_argument('--device',default='cpu')
args=p.parse_args(); folder=Path(args.models); script=Path(args.eval_script).resolve()
fingerprints={}
for path in args.data:
 for file in sorted(Path(path).resolve().rglob('*')):
  if file.is_file() and (file.suffix=='.parquet' or file.name in ('info.json','atlas_procedencia.jsonl')):
   with file.open('rb') as f: fingerprints[str(file)]=hashlib.file_digest(f,'sha256').hexdigest()
if not fingerprints: raise ValueError('No se encontraron datos')
for n in args.sizes:
 for seed in args.seeds:
  ck=(folder/f'bc-n{n}-s{seed}.pt').resolve()
  if not ck.is_file(): raise FileNotFoundError(f'Falta checkpoint {ck}')
  with ck.open('rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
  for condition in args.conditions:
   output=Path(str(ck)+'.'+condition+'.json')
   if output.exists():
    data=json.loads(output.read_text(encoding='utf-8'));c=data['contract']
    if c['checkpoint_sha256']!=digest or c['condition']!=condition or c['episodes']!=args.episodes or c['eval_seed']!=args.eval_seed or c['datasets']!=fingerprints or c['device_type']!=args.device.split(':',1)[0]:
     raise ValueError(f'Resultado incompatible {output}')
    if [e['seed'] for e in data['episodes']]!=list(range(args.eval_seed,args.eval_seed+args.episodes)):
     raise ValueError(f'Episodios incompletos {output}')
    print('Resultado existente',output,flush=True);continue
   command=[sys.executable,'-u',str(script),'--data',*args.data,'--checkpoint',str(ck),
            '--condition',condition,'--episodes',str(args.episodes),'--eval-seed',str(args.eval_seed),'--device',args.device]
   with (folder/f'bc-n{n}-s{seed}-{condition}.log').open('a',encoding='utf-8') as log:
    subprocess.run(command,stdout=log,stderr=subprocess.STDOUT,check=True,env=os.environ)
   if not output.exists(): print('Pausa segura',ck,condition,flush=True);sys.exit(0)
   print('Completado',n,seed,condition,flush=True)
