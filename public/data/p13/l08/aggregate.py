"""Agrega resultados completos; bootstrap anidado de semillas y episodios."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

p=argparse.ArgumentParser(); p.add_argument('--bc',required=True); p.add_argument('--policies')
p.add_argument('--diffusion-policies',help='Directorio de difusión si se guardó separado del de ACT')
p.add_argument('--out',required=True); p.add_argument('--sizes',type=int,nargs='+',default=[10,25,50,100,200])
p.add_argument('--seeds',type=int,nargs='+',default=[0,1])
p.add_argument('--conditions',nargs='+',default=['id','position','light','object','push'])
p.add_argument('--bootstrap',type=int,default=2000)
p.add_argument('--bc-id-mode',choices=['matched','original'],default='matched')
p.add_argument('--families',nargs='+',choices=['bc','act','diffusion'],default=['bc','act','diffusion']); args=p.parse_args()
if 'act' in args.families and not args.policies: p.error('Se necesita --policies para ACT')
if 'diffusion' in args.families and not (args.diffusion_policies or args.policies): p.error('Se necesita un directorio de difusión')
rng=np.random.default_rng(2026); result=[]; checkpoint_hashes={}; evaluation_backends={}
for policy in args.families:
    for condition in args.conditions:
        for n in args.sizes:
            rows=[]
            for seed in args.seeds:
                if policy=='bc':
                    name=(f'bc-n{n}-s{seed}.json' if args.bc_id_mode=='original' else f'bc-n{n}-s{seed}.pt.id.json') if condition=='id' else f'bc-n{n}-s{seed}.pt.{condition}.json'
                    path=Path(args.bc)/name
                else:
                    suffix=f'.{condition}.open.json' if policy=='act' else f'.{condition}.eval.json'
                    policy_root=args.diffusion_policies if policy=='diffusion' and args.diffusion_policies else args.policies
                    path=Path(policy_root)/f'{policy}-n{n}-s{seed}.pt{suffix}'
                if not path.is_file(): raise FileNotFoundError(f'Falta resultado: {path}')
                record=json.loads(path.read_text(encoding='utf-8'))
                episodes=record['episodes'] if policy=='bc' else record['records']
                if policy!='bc' or condition!='id' or args.bc_id_mode=='matched':
                    model_root=Path(args.bc if policy=='bc' else policy_root)
                    checkpoint=model_root/f'{policy}-n{n}-s{seed}.pt'
                    if checkpoint not in checkpoint_hashes:
                        with checkpoint.open('rb') as stream:
                            checkpoint_hashes[checkpoint]=hashlib.file_digest(stream,'sha256').hexdigest()
                    contract=record['contract']
                    if (contract['checkpoint_sha256']!=checkpoint_hashes[checkpoint] or
                        contract['condition']!=condition or contract['episodes']!=100 or
                        contract['eval_seed']!=20000):
                        raise ValueError(f'{path}: contrato incompatible con el checkpoint o la condición')
                    backend=(contract['device_type'],contract['torch'])
                    if policy in evaluation_backends and evaluation_backends[policy]!=backend:
                        raise ValueError(f'{path}: backend o versión Torch mezclados en {policy}')
                    evaluation_backends[policy]=backend
                    if policy=='act' and contract['ensemble']:
                        raise ValueError(f'{path}: se esperaba ACT en bucle abierto')
                    if policy=='diffusion' and (contract['execute']!=8 or contract['ddim_steps']!=10):
                        raise ValueError(f'{path}: horizonte o muestreo distintos')
                values=np.array([bool(e['success']) for e in episodes],dtype=float)
                if len(values)!=100: raise ValueError(f'{path}: se esperaban 100 episodios, hay {len(values)}')
                if [e['seed'] for e in episodes] != list(range(20000,20100)):
                    raise ValueError(f'{path}: las semillas de escena no están emparejadas')
                if any(type(e['success']) is not bool for e in episodes) or record['successes']!=int(values.sum()):
                    raise ValueError(f'{path}: etiquetas o total de éxitos incompatibles')
                rows.append(values)
            means=np.array([x.mean() for x in rows]); boots=[]
            for _ in range(args.bootstrap):
                selected=rng.integers(len(rows),size=len(rows))
                # Las mismas semillas de escena se reutilizan entre entrenamientos: remuestreo emparejado.
                scenes=rng.integers(len(rows[0]),size=len(rows[0]))
                boots.append(np.mean([rows[i][scenes].mean() for i in selected]))
            lo,hi=np.quantile(boots,[.025,.975])
            z=1.96; trials=len(rows[0]); den=1+z*z/trials
            centers=(means+z*z/(2*trials))/den
            radii=z/den*np.sqrt(means*(1-means)/trials+z*z/(4*trials*trials))
            wilson=np.stack((np.maximum(0,centers-radii),np.minimum(1,centers+radii)),axis=1)
            result.append({'policy':policy,'condition':condition,'n':n,'mean':float(means.mean()),
                           'bootstrap95':[float(lo),float(hi)],'per_seed':means.tolist(),
                           'per_seed_wilson95':wilson.tolist(),
                           'training_seeds':args.seeds,'episodes_per_seed':trials})
Path(args.out).write_text(json.dumps(result,indent=2),encoding='utf-8')
print('Filas agregadas',len(result),flush=True)
