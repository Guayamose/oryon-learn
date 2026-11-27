"""Evalúa un checkpoint BC en una condición OOD por proceso."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
import torch
import p13_bc as bc
from p13_pusht import leer_lerobot
from ood_task import OODTask
from training_resume import dataset_fingerprints

p = argparse.ArgumentParser()
p.add_argument('--data', nargs='+', required=True); p.add_argument('--checkpoint', required=True)
p.add_argument('--condition', choices=['id', 'position', 'light', 'object', 'push'], required=True)
p.add_argument('--episodes', type=int, default=100); p.add_argument('--eval-seed', type=int, default=20000)
p.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
args = p.parse_args()
if args.episodes < 1: p.error('El número de episodios debe ser positivo')
ck = torch.load(args.checkpoint, map_location='cpu', weights_only=False)
pool = []
for path in args.data:
    info, _, episodes, _ = leer_lerobot(path)
    a, b = map(int, info['splits']['train'].split(':'))
    pool.extend(episodes[a:b])
if ck.get('contract',{}).get('datasets') is not None and ck['contract']['datasets']!=dataset_fingerprints(args.data):
    raise ValueError('Los datos no coinciden con el entrenamiento')
pool_limit=ck.get('contract',{}).get('pool_limit')
if pool_limit is not None:
    if not 1<=pool_limit<=len(pool):raise ValueError('Límite de reserva inválido')
    pool=pool[:pool_limit]
order = np.random.default_rng(ck['subset_seed']).permutation(len(pool))
reference = np.concatenate([bc.matriz(pool[i]) for i in order[:ck['n']]])
bc.TareaEmpujeT = lambda: OODTask(args.condition)
net = bc.Politica().to(args.device); net.load_state_dict(ck['state_dict'])
target = Path(args.checkpoint + '.' + args.condition + '.json')
partial = Path(str(target)+'.partial'); pause = Path(str(args.checkpoint)+'.pause')
with Path(args.checkpoint).open('rb') as f: ck_hash=hashlib.file_digest(f,'sha256').hexdigest()
contract={'checkpoint_sha256':ck_hash,'condition':args.condition,'episodes':args.episodes,
          'eval_seed':args.eval_seed,'datasets':dataset_fingerprints(args.data),
          'device_type':torch.device(args.device).type,'torch':torch.__version__}
expected=list(range(args.eval_seed,args.eval_seed+args.episodes)); records=[]
if partial.exists():
    data=json.loads(partial.read_text(encoding='utf-8'))
    if data['contract']!=contract: raise ValueError('Contrato de evaluación parcial distinto')
    records=data['episodes']
    if [e['seed'] for e in records]!=expected[:len(records)]: raise ValueError('Semillas parciales incompatibles')
for start in range(len(records),len(expected),32):
    batch=bc.evaluar(net, ck['stats'], expected[start:start+32], reference, args.device)
    for episode in batch['episodes']:
        if args.condition == 'push':
            r = np.random.default_rng(episode['seed'] + 1000000)
            kick_at = int(r.integers(50,151)); direction = 1 if r.integers(2) else -1
            episode['perturbation'] = {'step':kick_at, 'velocity_delta_m_s':.15 * direction,
                                       'applied':kick_at < episode['steps']}
        records.append(episode)
    temp=Path(str(partial)+'.tmp')
    temp.write_text(json.dumps({'contract':contract,'episodes':records}),encoding='utf-8'); temp.replace(partial)
    print(args.condition,'episodios',len(records),'/',len(expected),flush=True)
    if pause.exists(): pause.unlink(); print('Pausa tras grupo completo',flush=True); raise SystemExit(0)
k=sum(e['success'] for e in records); lo,hi=bc.wilson(k,len(records))
result={'contract':contract,'condition':args.condition,'successes':k,'n':len(records),
        'wilson':[max(0.,lo),min(1.,hi)],'episodes':records}
temp=Path(str(target)+'.tmp');temp.write_text(json.dumps(result,indent=2),encoding='utf-8');temp.replace(target)
partial.unlink(missing_ok=True)
print(args.condition,k,'/',len(records),'Wilson',result['wilson'],flush=True)
