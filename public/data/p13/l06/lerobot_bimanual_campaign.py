"""Entrena las cuatro réplicas LeRobot secuencialmente; no hace evaluaciones."""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('--transfer',required=True);p.add_argument('--insertion',required=True)
p.add_argument('--script',required=True);p.add_argument('--out',required=True)
p.add_argument('--device',choices=['cpu','cuda'],default='cuda')
p.add_argument('--tasks',nargs='+',choices=['transferencia','insercion'],default=['transferencia','insercion'])
p.add_argument('--seeds',nargs='+',type=int,default=[0,1])
p.add_argument('--train-wrapper',help='Envoltorio opcional que recibe el script de entrenamiento')
p.add_argument('--validate-only',action='store_true');args=p.parse_args()
if len(set(args.tasks))!=len(args.tasks) or len(set(args.seeds))!=len(args.seeds):p.error('Tareas y semillas no pueden repetirse')
script=Path(args.script).resolve();out=Path(args.out).resolve();out.mkdir(parents=True,exist_ok=True)
roots={'transferencia':Path(args.transfer).resolve(),'insercion':Path(args.insertion).resolve()}
for task in args.tasks:
    root=roots[task]
    files=sorted(f for f in root.rglob('*') if f.is_file() and
                 (f.suffix=='.parquet' or f.name in ('info.json','atlas_procedencia.jsonl')))
    if not files:raise ValueError(f'Faltan datos de {task}')
    fingerprints={}
    for f in files:
        with f.open('rb') as stream:fingerprints[str(f)]=hashlib.file_digest(stream,'sha256').hexdigest()
    for seed in args.seeds:
        label='transfer' if task=='transferencia' else 'insertion'
        ck=out/f'lerobot-act-{label}-k100-s{seed}.pt';manifest=Path(str(ck)+'.manifest.json')
        expected={'task':task,'dataset':fingerprints,'chunk':100,'train_episodes':50,'steps':12500,
                  'batch':8,'lr':1e-4,'seed':seed,'device_type':args.device,'lerobot':'0.3.3'}
        if ck.exists():
            if not manifest.exists():raise ValueError(f'Checkpoint sin manifiesto: {ck}')
            m=json.loads(manifest.read_text(encoding='utf-8'))
            with ck.open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
            if digest!=m['sha256'] or any(m['contract'].get(k)!=v for k,v in expected.items()):
                raise ValueError(f'Checkpoint incompatible: {ck}')
            print('Reutilizado',ck.name,flush=True);continue
        if args.validate_only:
            print('Pendiente',ck.name,'reanudable',Path(str(ck)+'.resume.pt').exists(),flush=True);continue
        prefix=([sys.executable,'-u',str(Path(args.train_wrapper).resolve()),str(script)]
                if args.train_wrapper else [sys.executable,'-u',str(script)])
        cmd=prefix+['train','--task',task,'--data',str(root),'--out',str(ck),
             '--device',args.device,'--chunk','100','--train-episodes','50','--steps','12500',
             '--batch','8','--seed',str(seed),'--save-every','1000']
        if Path(str(ck)+'.resume.pt').exists():cmd.append('--resume')
        print('Iniciado',ck.name,flush=True)
        with Path(str(ck)+'.campaign.log').open('a',encoding='utf-8') as log:
            subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT,env=os.environ,check=True)
        if not ck.exists():print('Pausa segura',ck.name,flush=True);sys.exit(0)
        print('Finalizado',ck.name,flush=True)
