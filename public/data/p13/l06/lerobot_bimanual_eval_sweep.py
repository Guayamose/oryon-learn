"""Evalúa secuencialmente checkpoints LeRobot ya disponibles, con semillas pareadas."""
import argparse,hashlib,json,os,subprocess,sys
from pathlib import Path

p=argparse.ArgumentParser();p.add_argument('--out',required=True);p.add_argument('--script',required=True)
p.add_argument('--device',choices=['cpu','cuda'],default='cpu');args=p.parse_args()
root=Path(args.out).resolve();script=Path(args.script).resolve()
for task,label in (('transferencia','transfer'),('insercion','insertion')):
 for seed in (0,1):
  ck=root/f'lerobot-act-{label}-k100-s{seed}.pt';manifest=Path(str(ck)+'.manifest.json')
  if not ck.exists():print('Checkpoint pendiente',ck.name,flush=True);continue
  if not manifest.exists():raise ValueError(f'Falta manifiesto: {ck}')
  m=json.loads(manifest.read_text(encoding='utf-8'))
  with ck.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
  expected={'task':task,'seed':seed,'chunk':100,'train_episodes':50,'steps':12500,'batch':8,'lr':1e-4,'lerobot':'0.3.3'}
  if sha!=m['sha256'] or any(m['contract'].get(k)!=v for k,v in expected.items()):raise ValueError(f'Checkpoint incompatible: {ck}')
  for ensemble in (False,True):
   mode='ensemble' if ensemble else 'open';result=Path(str(ck)+f'.{mode}.json')
   if result.exists():
    data=json.loads(result.read_text(encoding='utf-8'));c=data['contract'];records=data['records']
    if (c['checkpoint_sha256']!=sha or c['task']!=task or c['device_type']!=args.device or
        c['ensemble']!=ensemble or c['eval_seed']!=20000 or c['episodes']!=100 or c['max_steps'] is not None or
        [r['seed'] for r in records]!=list(range(20000,20100)) or data['successes']!=sum(r['success'] for r in records) or
        any(r['steps']!=400 or len(r['trace'])!=400 for r in records)):
     raise ValueError(f'Evaluación incompatible: {result}')
    # No retener las trazas completas al lanzar el siguiente evaluador.
    del records, data
    print('Reutilizado',result.name,flush=True);continue
   cmd=[sys.executable,'-u',str(script),'eval','--task',task,'--out',str(ck),'--device',args.device,
        '--episodes','100','--eval-seed','20000']
   if ensemble:cmd.append('--ensemble')
   print('Iniciado',result.name,flush=True)
   with Path(str(result)+'.sweep.log').open('a',encoding='utf-8') as log:
    subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT,env=os.environ,check=True)
   if not result.exists():print('Pausa segura',result.name,flush=True);sys.exit(0)
   print('Finalizado',result.name,flush=True)
