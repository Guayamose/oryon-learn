"""Evalúa ACT en ALOHA con episodios independientes agrupados para inferencia.

El tamaño de lote afecta a la latencia medida y potencialmente al redondeo;
contrastar primero contra despliegues secuenciales con el mismo checkpoint.
"""
import argparse
import hashlib
import json
import time
from pathlib import Path
import numpy as np
import torch
from act_model import ACT, temporal_ensemble
from p13_aloha import TareaAloha
from p13_pusht import wilson

p=argparse.ArgumentParser();p.add_argument('--checkpoint',required=True);p.add_argument('--out',required=True)
p.add_argument('--task',choices=['transferencia','insercion'],required=True)
p.add_argument('--episodes',type=int,default=100);p.add_argument('--eval-seed',type=int,default=20000)
p.add_argument('--batch',type=int,default=4);p.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
p.add_argument('--ensemble',action='store_true');p.add_argument('--m',type=float,default=.01);args=p.parse_args()
if args.batch<1 or args.episodes<1 or args.m<0:p.error('Lote, episodios o peso inválidos')
device=torch.device(args.device); ck=torch.load(args.checkpoint,map_location=device,weights_only=False)
if ck['task']!=args.task:raise ValueError('El checkpoint pertenece a otra tarea')
model=ACT(len(ck['mean_s']),len(ck['mean_a']),ck['chunk'],ck['hidden'],ck['latent'],layers=ck['layers']).to(device)
model.load_state_dict(ck['weights']);model.eval()
with Path(args.checkpoint).open('rb') as f:digest=hashlib.file_digest(f,'sha256').hexdigest()
contract={'checkpoint_sha256':digest,'task':args.task,'episodes':args.episodes,'eval_seed':args.eval_seed,
          'batch':args.batch,'ensemble':args.ensemble,'m':args.m,'device_type':device.type,'torch':torch.__version__}
out=Path(args.out);partial=Path(str(out)+'.partial');pause=Path(str(args.checkpoint)+'.pause')
records=[];times=[]
if partial.exists():
 data=json.loads(partial.read_text(encoding='utf-8'))
 if data['contract']!=contract:raise ValueError('Contrato parcial distinto')
 records,times=data['records'],data['batch_times']
 if [r['seed'] for r in records]!=list(range(args.eval_seed,args.eval_seed+len(records))):raise ValueError('Semillas parciales incompatibles')
for start in range(args.eval_seed+len(records),args.eval_seed+args.episodes,args.batch):
 seeds=list(range(start,min(start+args.batch,args.eval_seed+args.episodes)))
 tasks=[TareaAloha(args.task) for _ in seeds]
 for task,seed in zip(tasks,seeds):task.reiniciar(seed)
 chunks=[[] for _ in tasks]; successes=[False]*len(tasks); traces=[[] for _ in tasks]
 for t in range(tasks[0].pasos_max):
  if args.ensemble or t%ck['chunk']==0:
   obs=[task.observar(True) for task in tasks]
   image=torch.as_tensor(np.stack([o[task.clave_imagen].transpose(2,0,1).copy() for o,task in zip(obs,tasks)]),device=device,dtype=torch.float32)/255
   state=torch.as_tensor(np.stack([(o['observation.state']-ck['mean_s'])/ck['std_s'] for o in obs]),device=device,dtype=torch.float32)
   if device.type=='cuda':torch.cuda.synchronize(device)
   begin=time.perf_counter()
   with torch.no_grad():pred=model(image,state)[0]
   if device.type=='cuda':torch.cuda.synchronize(device)
   times.append(time.perf_counter()-begin)
   for i in range(len(tasks)):chunks[i].append((t,pred[i]))
  for i,task in enumerate(tasks):
   chunks[i]=[(s,a) for s,a in chunks[i] if t<s+len(a)]
   action=temporal_ensemble(chunks[i],t,args.m) if args.ensemble else chunks[i][-1][1][t-chunks[i][-1][0]]
   _,reward,ok,done=task.actuar(action.cpu().numpy()*ck['std_a']+ck['mean_a'])
   if done:raise ValueError('El contrato ALOHA esperado registra todos los pasos')
   successes[i] |= bool(ok)
   traces[i].append({'state':task.observar(False)['observation.state'].tolist(),'reward':float(reward)})
 for i,seed in enumerate(seeds):records.append({'seed':seed,'success':successes[i],'steps':len(traces[i]),'trace':traces[i]})
 for task in tasks:
  if task.env.renderer is not None:task.env.renderer.close()
 temp=Path(str(partial)+'.tmp');temp.write_text(json.dumps({'contract':contract,'records':records,'batch_times':times}),encoding='utf-8');temp.replace(partial)
 print('Evaluados',len(records),'/',args.episodes,'éxitos',sum(r['success'] for r in records),flush=True)
 if pause.exists():pause.unlink();print('Pausa tras grupo completo',flush=True);raise SystemExit(0)
k=sum(r['success'] for r in records);lo,hi=wilson(k,len(records))
result={'contract':contract,'successes':k,'episodes':len(records),'wilson95':[max(0.,lo),min(1.,hi)],
        'batch_inference_latency_ms_median':float(np.median(times)*1000),'records':records}
temp=Path(str(out)+'.tmp');temp.write_text(json.dumps(result,indent=2),encoding='utf-8');temp.replace(out)
partial.unlink(missing_ok=True)
print('Resultado',k,'/',len(records),'Wilson',result['wilson95'],flush=True)
