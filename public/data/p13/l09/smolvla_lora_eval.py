"""Despliegue SmolVLA base o LoRA en las tareas lingüísticas de Push-T."""
import argparse
import hashlib
import json
import time
from pathlib import Path
import numpy as np
import torch
from language_tasks import LanguageTask
from p13_pusht import wilson
from smolvla_adapter import IMAGE_KEY,training_stats
from train_smolvla_lora import construct,config_fingerprints
from lora_utils import matching_fingerprints
from portable_checkpoint import load_trained_checkpoint
from window_data import load_episodes
from training_resume import dataset_fingerprints

p=argparse.ArgumentParser();p.add_argument('--blue',required=True);p.add_argument('--orange',required=True)
p.add_argument('--base',required=True);p.add_argument('--backbone',required=True);p.add_argument('--checkpoint')
p.add_argument('--out',required=True);p.add_argument('--goal',choices=['azul','naranja'],required=True)
p.add_argument('--second-goal',choices=['azul','naranja']);p.add_argument('--instruction',required=True)
p.add_argument('--episodes',type=int,default=100);p.add_argument('--eval-seed',type=int,default=70000)
p.add_argument('--max-steps',type=int,help='Solo para diagnósticos; por defecto se usa el horizonte completo del entorno')
p.add_argument('--record-noise-hash',action='store_true',help='Registra huellas de ruido por fragmento para controles de paridad')
p.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu');p.add_argument('--rank',type=int,default=8);p.add_argument('--alpha',type=float,default=16)
args=p.parse_args()
if args.episodes<1 or args.second_goal==args.goal or (args.max_steps is not None and args.max_steps<1):p.error('Número de episodios, horizonte o segunda meta inválidos')
started=time.perf_counter();device=torch.device(args.device);groups=[]
if device.type=='cuda':torch.cuda.reset_peak_memory_stats(device)
for path in (args.blue,args.orange):
 info,episodes=load_episodes(path,'observation.image');a,b=map(int,info['splits']['train'].split(':'));groups.append(episodes[a:b])
stats=training_stats(groups)
with (Path(args.base)/'model.safetensors').open('rb') as f:base_hash=hashlib.file_digest(f,'sha256').hexdigest()
checkpoint_hash=None;trained=None
if args.checkpoint:
 with Path(args.checkpoint).open('rb') as f:checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
 trained=load_trained_checkpoint(args.checkpoint)
 c=trained['contract']
 if (c['base_sha256']!=base_hash or c['rank']!=args.rank or c['alpha']!=args.alpha or
     not matching_fingerprints(c['datasets'],dataset_fingerprints([args.blue,args.orange])) or
     not matching_fingerprints(c['config_fingerprints'],config_fingerprints(args.base,args.backbone))):
  raise ValueError('Checkpoint o datos incompatibles')
 for key in stats:
  for measure in stats[key]:
   if not np.array_equal(stats[key][measure],trained['stats'][key][measure]):raise ValueError('Estadísticas diferentes')
model,names,heads=construct(args.base,args.backbone,stats,args.rank,args.alpha)
if trained is not None:
 if names!=trained['contract']['lora_targets'] or heads!=tuple(trained['contract']['trainable_heads']):raise ValueError('Adaptadores incompatibles')
 params={n:p for n,p in model.named_parameters() if p.requires_grad}
 if set(params)!=set(trained['trainable']):raise ValueError('Lista de pesos entrenables incompatible')
 with torch.no_grad():
  for name,param in params.items():param.copy_(trained['trainable'][name])
model=model.to(device).eval();task=LanguageTask(args.goal)
contract={'base_sha256':base_hash,'checkpoint_sha256':checkpoint_hash,'datasets':dataset_fingerprints([args.blue,args.orange]),
          'config_fingerprints':config_fingerprints(args.base,args.backbone),'goal':args.goal,'second_goal':args.second_goal,'instruction':args.instruction,'instruction_protocol':'fixed_for_episode',
          'chunk_transition':'finish_pending_before_replanning','episodes':args.episodes,'eval_seed':args.eval_seed,
          'max_steps':args.max_steps,'trace_version':2,'record_noise_hash':args.record_noise_hash,'autocast':False,
          'device_type':device.type,'torch':torch.__version__,'rank':args.rank,'alpha':args.alpha}
out=Path(args.out);partial=Path(str(out)+'.partial');pause=Path(str(out)+'.pause');records=[];times=[];clipped=0;components=0
if partial.exists():
 data=json.loads(partial.read_text(encoding='utf-8'))
 if data['contract']!=contract:raise ValueError('Contrato de evaluación parcial distinto')
 records,times,clipped,components=data['records'],data['times'],data['clipped'],data['components']
 if [e['seed'] for e in records]!=list(range(args.eval_seed,args.eval_seed+len(records))):raise ValueError('Semillas parciales incompatibles')
for seed in range(args.eval_seed+len(records),args.eval_seed+args.episodes):
 task.goal=args.goal;task.reiniciar(seed);model.reset();phase=0;pending=[];trace=[];noise_hashes=[]
 gen=torch.Generator(device=device).manual_seed(seed)
 for t in range(min(task.pasos_max,args.max_steps) if args.max_steps is not None else task.pasos_max):
  if not pending:
   obs=task.observar(True);batch={IMAGE_KEY:torch.as_tensor(obs['observation.image'].transpose(2,0,1).copy(),device=device,dtype=torch.float32)[None]/255,
    'observation.state':torch.as_tensor(obs['observation.state'],device=device,dtype=torch.float32)[None],'task':[args.instruction]}
   noise=torch.randn((1,16,32),generator=gen,device=device)
   if args.record_noise_hash:noise_hashes.append(hashlib.sha256(noise.detach().cpu().numpy().tobytes()).hexdigest())
   if device.type=='cuda':torch.cuda.synchronize(device)
   start=time.perf_counter()
   with torch.no_grad():sample=model.predict_action_chunk(batch,noise=noise)[0].float().cpu().numpy()
   if device.type=='cuda':torch.cuda.synchronize(device)
   times.append(time.perf_counter()-start)
   if sample.shape!=(16,2) or not np.isfinite(sample).all():raise ValueError('Salida de acción inválida')
   pending=list(sample[:8])
  raw=pending.pop(0);action=np.clip(raw,0,512);clipped+=int(np.count_nonzero(raw!=action));components+=len(raw)
  applied,_,ok,_=task.actuar(action);pose=task.env.pose()
  trace.append({'raw_action':raw.tolist(),'action':np.asarray(applied).tolist(),'agent':(task.env.agente()*1000).tolist(),'object':(pose[:2]*1000).tolist(),'angle':float(pose[2]),
                'coverage':task.coverage(),'phase':phase})
  if ok:
   if phase==0 and args.second_goal:phase=1;task.goal=args.second_goal
   else:phase=2;break
 record={'seed':seed,'success':phase==2,'steps':t+1,'trace':trace}
 if args.record_noise_hash:record['noise_sha256']=noise_hashes
 records.append(record)
 temp=Path(str(partial)+'.tmp');temp.write_text(json.dumps({'contract':contract,'records':records,'times':times,'clipped':clipped,'components':components}),encoding='utf-8');temp.replace(partial)
 print('semilla',seed,'éxito',phase==2,flush=True)
 if pause.exists():pause.unlink();print('Pausa tras episodio',seed,flush=True);raise SystemExit(0)
k=sum(e['success'] for e in records);lo,hi=wilson(k,len(records))
result={'contract':contract,'successes':k,'episodes':len(records),'wilson95':[max(0.,lo),min(1.,hi)],
        'inference_ms_median':float(np.median(times)*1000),'fraction_clipped_components':clipped/components,
        'wall_seconds_this_run':time.perf_counter()-started,
        'cuda_peak_allocated_bytes_this_run':torch.cuda.max_memory_allocated(device) if device.type=='cuda' else None,
        'cuda_peak_reserved_bytes_this_run':torch.cuda.max_memory_reserved(device) if device.type=='cuda' else None,'records':records}
temp=Path(str(out)+'.tmp');temp.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');temp.replace(out);partial.unlink(missing_ok=True)
if task.env.renderer:task.env.renderer.close()
print('Éxito',k,'/',len(records),'Wilson',result['wilson95'],flush=True)
