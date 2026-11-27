"""Barrido anidado de ACT y difusión, con evaluaciones por condición."""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--data', nargs='+', required=True); p.add_argument('--out', required=True)
p.add_argument('--act-script', required=True); p.add_argument('--diffusion-script', required=True)
p.add_argument('--sizes', nargs='+', type=int, default=[10,25,50,100,200])
p.add_argument('--seeds', nargs='+', type=int, default=[0,1])
p.add_argument('--conditions', nargs='+', default=['id','position','light','object','push'])
p.add_argument('--steps', type=int, default=2000); p.add_argument('--episodes', type=int, default=100)
p.add_argument('--families',nargs='+',choices=['act','diffusion'],default=['act','diffusion'])
p.add_argument('--phase',choices=['both','train','eval'],default='both',
               help='Eval omite checkpoints aún no terminados; se puede repetir después.')
p.add_argument('--train-device',choices=['cpu','cuda']);p.add_argument('--eval-device',choices=['cpu','cuda'])
p.add_argument('--train-wrapper',help='Envoltorio opcional de medición: recibe el script y sus argumentos.')
p.add_argument('--eval-wrapper',help='Envoltorio opcional para medir cada evaluación.')
p.add_argument('--pool-limit',type=int,help='Limita episodios antes de permutarlos; útil para el contraste de diversidad.')
args = p.parse_args()
if args.pool_limit is not None and args.pool_limit<1: p.error('La reserva debe contener al menos un episodio')
out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
data = [str(Path(x).resolve()) for x in args.data]
scripts = {'act':str(Path(args.act_script).resolve()), 'diffusion':str(Path(args.diffusion_script).resolve())}
fingerprints={}
for path in data:
    for file in sorted(Path(path).rglob('*')):
        if file.is_file() and (file.suffix=='.parquet' or file.name in ('info.json','atlas_procedencia.jsonl')):
            with file.open('rb') as f: fingerprints[str(file)]=hashlib.file_digest(f,'sha256').hexdigest()
if not fingerprints: raise ValueError('No se encontraron datos')
for policy in args.families:
    script = scripts[policy]
    for n in args.sizes:
        for seed in args.seeds:
            ck = str((out / f'{policy}-n{n}-s{seed}.pt').resolve())
            common = [sys.executable, '-u', script]
            train_command=([sys.executable,'-u',str(Path(args.train_wrapper).resolve()),script]
                           if args.train_wrapper else common)
            eval_command=([sys.executable,'-u',str(Path(args.eval_wrapper).resolve()),script]
                          if args.eval_wrapper else common)
            opts = ['--data', *data, '--out', ck, '--steps', str(args.steps), '--seed', str(seed),
                    '--train-episodes', str(n), '--subset-seed', '2026']
            if policy == 'act': opts += ['--task', 'empuje_t', '--chunk', '20', '--batch', '8']
            else: opts += ['--batch', '64']
            if args.pool_limit is not None: opts += ['--pool-limit',str(args.pool_limit)]
            if args.train_device: opts += ['--device',args.train_device]
            with (out / f'{policy}-n{n}-s{seed}.log').open('a', encoding='utf-8') as log:
                manifest_path=Path(ck+'.manifest.json')
                if Path(ck).exists():
                    if not manifest_path.exists(): raise ValueError(f'Sin manifiesto del checkpoint {ck}')
                    manifest=json.loads(manifest_path.read_text(encoding='utf-8'))
                    with open(ck,'rb') as f: actual=hashlib.file_digest(f,'sha256').hexdigest()
                    c=manifest['contract']
                    if (actual!=manifest['sha256'] or c['datasets']!=fingerprints or c['seed']!=seed or
                        c['train_episodes']!=n or c['subset_seed']!=2026 or c['target_steps']!=args.steps or
                        c['pool_limit']!=args.pool_limit or c['batch']!=(8 if policy=='act' else 64)):
                        raise ValueError(f'Checkpoint incompatible: {ck}')
                    expected = ({'task':'empuje_t','chunk':20,'hidden':128,'latent':16,'layers':2,'beta':.1,'lr':1e-4}
                                if policy=='act' else {'horizon':16,'noise_steps':100,'ema_decay':.995,'lr':1e-4})
                    if any(c.get(k)!=v for k,v in expected.items()): raise ValueError(f'Modelo incompatible: {ck}')
                    if args.train_device and c['device_type']!=args.train_device:
                        raise ValueError(f'Dispositivo de entrenamiento incompatible: {ck}')
                else:
                    if args.phase=='eval':
                        print('Checkpoint aún no disponible',ck,flush=True);continue
                    if Path(ck+'.resume.pt').exists(): opts+=['--resume']
                    subprocess.run(train_command + ['train'] + opts, stdout=log, stderr=subprocess.STDOUT, check=True, env=os.environ)
                    if not Path(ck).exists():
                        print('Pausa segura',ck,flush=True); sys.exit(0)
                if args.phase=='train':
                    print('Entrenamiento disponible',ck,flush=True);continue
                for condition in args.conditions:
                    test = ['eval', '--out', ck, '--episodes', str(args.episodes), '--eval-seed', '20000', '--condition', condition]
                    if args.eval_device: test += ['--device',args.eval_device]
                    if policy == 'act': test += ['--task', 'empuje_t']
                    result=Path(ck+'.'+condition+('.open.json' if policy=='act' else '.eval.json'))
                    if result.exists():
                        prior=json.loads(result.read_text(encoding='utf-8'))
                        with open(ck,'rb') as f: actual=hashlib.file_digest(f,'sha256').hexdigest()
                        if (prior['contract']['checkpoint_sha256']!=actual or prior['contract']['condition']!=condition or
                            prior['contract']['episodes']!=args.episodes or prior['contract']['eval_seed']!=20000):
                            raise ValueError(f'Resultado incompatible: {result}')
                        if args.eval_device and prior['contract']['device_type']!=args.eval_device:
                            raise ValueError(f'Dispositivo de evaluación incompatible: {result}')
                        if policy=='act' and (prior['contract']['ensemble'] or prior['contract']['m']!=.01):
                            raise ValueError(f'Ensamblado incompatible: {result}')
                        if policy=='diffusion' and (prior['contract']['execute']!=8 or prior['contract']['ddim_steps']!=10):
                            raise ValueError(f'Horizontes incompatibles: {result}')
                    else:
                        subprocess.run(eval_command + test, stdout=log, stderr=subprocess.STDOUT, check=True, env=os.environ)
                        if not result.exists():
                            print('Pausa segura durante evaluación',ck,condition,flush=True); sys.exit(0)
            print(f'{policy}: {n} demostraciones, semilla {seed}, condiciones {args.conditions}', flush=True)
