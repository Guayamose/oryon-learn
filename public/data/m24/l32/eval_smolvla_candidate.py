"""Evaluación candidata de SmolVLA ajustado en Push-T lingüístico; no ejecutada."""
import argparse,hashlib,json,sys,time
from pathlib import Path
import numpy as np
import torch
from draccus.parsers.decoding import decode
from lerobot.policies.smolvla.configuration_smolvla import SmolVLAConfig
from lerobot.policies.smolvla.modeling_smolvla import SmolVLAPolicy
from smolvla_adapter import IMAGE_KEY,configure_2d
for path in ('public/data/p13/l02','public/data/p13/l06','public/data/p13/l07','public/data/p13/l08','public/data/p13/l09'):
    sys.path.insert(0,str(Path(path).resolve()))
from language_tasks import LanguageTask,INSTRUCTIONS
from p13_pusht import wilson

def load_partial(path,contract):
 saved=json.loads(path.read_text(encoding='utf8'))
 if saved['contract']!=contract:raise ValueError('Contrato de evaluación incompatible')
 records=saved['records'];latencies=saved['latencies'];seeds=contract['seeds'];episodes=contract['episodes']
 if len(records)>episodes or [r['seed'] for r in records]!=seeds[:len(records)]:
  raise ValueError('Semillas de evaluación incompatibles')
 return records,latencies

def save_partial(path,contract,records,latencies):
 temporary=path.with_suffix(path.suffix+'.tmp')
 temporary.write_text(json.dumps({'contract':contract,'records':records,'latencies':latencies},indent=2),encoding='utf8')
 temporary.replace(path)

def clip_action(raw):
 raw=np.asarray(raw)
 if raw.shape!=(2,) or not np.isfinite(raw).all():raise ValueError('Acción física incompatible')
 target=np.clip(raw,0,512)
 return target,int(np.count_nonzero(raw!=target)),raw.size

def main():
 p=argparse.ArgumentParser();p.add_argument('--base',required=True);p.add_argument('--backbone',required=True)
 p.add_argument('--checkpoint',required=True);p.add_argument('--output',required=True);p.add_argument('--device',choices=('cpu','cuda'),default='cpu')
 p.add_argument('--policy-type',choices=('full','lora'),default='full');p.add_argument('--blue');p.add_argument('--orange')
 p.add_argument('--condition',choices=('id','object','new-l'),default='id');p.add_argument('--goal',choices=('azul','naranja'),required=True)
 p.add_argument('--episodes',type=int,default=50);p.add_argument('--seed',type=int,default=70000);p.add_argument('--seeds',help='JSON con semillas emparejadas');p.add_argument('--max-steps',type=int,help='solo para diagnóstico; omitir para evaluación completa');p.add_argument('--profile-seed',type=int,help='episodio adicional fuera de la reserva, antes de evaluar');p.add_argument('--resume',action='store_true')
 args=p.parse_args();torch.set_num_threads(1);device=torch.device(args.device)
 if device.type=='cuda' and not torch.cuda.is_available():raise RuntimeError('CUDA no disponible')
 if args.episodes<1 or (args.max_steps is not None and args.max_steps<1):p.error('presupuestos deben ser positivos')
 seeds=json.loads(Path(args.seeds).read_text(encoding='utf8')) if args.seeds else list(range(args.seed,args.seed+args.episodes))
 if not isinstance(seeds,list) or len(seeds)!=args.episodes or any(type(x) is not int or x<0 for x in seeds) or len(set(seeds))!=len(seeds):p.error('semillas inválidas')
 if args.profile_seed is not None and (args.profile_seed<0 or args.profile_seed in seeds):p.error('perfil debe usar semilla ajena a la reserva')
 # Cada condición se ejecuta en su propio proceso: scaled_object modifica geometría global.
 if args.condition=='object':
  from ood_task import scaled_object
  scaled_object(.8)
 if args.condition=='new-l':
  from new_object import install_l_object
  install_l_object()
 if args.policy_type=='lora':
  if not args.blue or not args.orange:p.error('LoRA requiere --blue y --orange para verificar datos')
  from load_shared_lora import load_shared_lora
  model,_=load_shared_lora(args.base,args.backbone,args.checkpoint,args.blue,args.orange,device)
 else:
  raw=json.loads((Path(args.base)/'config.json').read_text(encoding='utf8'))
  if raw.pop('type')!='smolvla':raise ValueError('Tipo incompatible')
  cfg=decode(SmolVLAConfig,raw);cfg.load_vlm_weights=False;cfg.vlm_model_name=str(Path(args.backbone).resolve());cfg.device='cpu'
  model=SmolVLAPolicy(cfg);ck=torch.load(args.checkpoint,map_location='cpu',weights_only=False)
  configure_2d(model,ck['stats']);model.load_state_dict(ck['weights'],strict=True);model=model.to(device).eval()
 assert next(model.model.parameters()).device.type==device.type
 task=LanguageTask(args.goal);records=[];latencies=[]
 max_steps=task.pasos_max if args.max_steps is None else min(args.max_steps,task.pasos_max)
 with Path(args.checkpoint).open('rb') as f:checkpoint_sha=hashlib.file_digest(f,'sha256').hexdigest()
 contract={'policy_type':args.policy_type,'checkpoint_sha256':checkpoint_sha,'condition':args.condition,'goal':args.goal,'seeds':seeds,
           'episodes':args.episodes,'max_steps':max_steps,'trace_version':1,'device':str(device),'torch':torch.__version__,'chunk':16,'executed_actions':8}
 partial=Path(args.output+'.partial')
 if args.resume and partial.exists():
  records,latencies=load_partial(partial,contract)
  print('Reanudando desde',len(records),'episodios',flush=True)
 profile_file=Path(args.output+'.profile.json')
 if args.profile_seed is not None and profile_file.exists():
  old=json.loads(profile_file.read_text(encoding='utf8'))
  if (old['seed'],old['condition'],old['goal'],old['checkpoint_sha256'])!=(args.profile_seed,args.condition,args.goal,checkpoint_sha):
   raise ValueError('Perfil anterior incompatible')
 if args.profile_seed is not None and records and not profile_file.exists():raise ValueError('Falta el perfil anterior a la reserva')
 profile_pending=args.profile_seed is not None and not records and not profile_file.exists()
 pending_seeds=([args.profile_seed] if profile_pending else [])+seeds[len(records):]
 for seed in pending_seeds:
  profiling=profile_pending and seed==args.profile_seed
  latency_start=len(latencies);episode_start=time.perf_counter()
  torch.manual_seed(seed)
  if device.type=='cuda':torch.cuda.manual_seed(seed)
  model.reset();task.reiniciar(seed);pending=[];ok=False;clipped=components=0;trace=[]
  for t in range(max_steps):
   if not pending:
    obs=task.observar(True)
    batch={IMAGE_KEY:torch.as_tensor(obs['observation.image'].transpose(2,0,1).copy(),device=device,dtype=torch.float32)[None]/255,
           'observation.state':torch.as_tensor(obs['observation.state'],device=device,dtype=torch.float32)[None],
           'task':[INSTRUCTIONS[args.goal]]}
    if device.type=='cuda':torch.cuda.synchronize()
    before=time.perf_counter()
    with torch.no_grad(),torch.autocast(device_type='cuda',dtype=torch.bfloat16,enabled=device.type=='cuda'):
     actions=model.predict_action_chunk(batch)[0].float().cpu().numpy()
    if device.type=='cuda':torch.cuda.synchronize()
    latencies.append(time.perf_counter()-before)
    if actions.ndim!=2 or actions.shape[1]!=2 or not np.isfinite(actions).all():raise ValueError('Acciones incompatibles o no finitas')
    pending=list(actions[:8])
   raw=np.asarray(pending.pop(0));target,nclip,ncomponents=clip_action(raw);clipped+=nclip;components+=ncomponents
   applied,_,ok,_=task.actuar(target)
   trace.append({'raw_action_mm':raw.tolist(),'applied_action_mm':np.asarray(applied).tolist()})
   if ok:break
  record={'seed':seed,'success':bool(ok),'steps':t+1,'coverage':float(task.coverage()),
          'clipped_components':clipped,'total_components':components,'actions':trace}
  if profiling:
   duration=time.perf_counter()-episode_start;profile_latencies=latencies[latency_start:];del latencies[latency_start:]
   profile={'seed':seed,'condition':args.condition,'goal':args.goal,'steps':t+1,'seconds':duration,
            'median_model_latency_ms':float(np.median(profile_latencies)*1000),'checkpoint_sha256':checkpoint_sha,
            'peak_cuda_allocated_bytes':torch.cuda.max_memory_allocated(device) if device.type=='cuda' else None,
            'peak_cuda_reserved_bytes':torch.cuda.max_memory_reserved(device) if device.type=='cuda' else None,
            'note':'episodio adicional fuera de la reserva; no figura en resultados de prueba'}
   file=Path(args.output+'.profile.json');tmp=file.with_suffix(file.suffix+'.tmp');tmp.write_text(json.dumps(profile,indent=2),encoding='utf8');tmp.replace(file)
   print('Perfil fuera de reserva',json.dumps(profile),flush=True);continue
  records.append(record)
  print(args.condition,args.goal,seed,bool(ok),flush=True)
  save_partial(partial,contract,records,latencies)
 if task.env.renderer is not None:task.env.renderer.close()
 successes=sum(r['success'] for r in records);lo,hi=wilson(successes,len(records))
 result={'contract':contract,'condition':args.condition,'goal':args.goal,'successes':successes,'episodes':len(records),'wilson95':[max(0,lo),min(1,hi)],
         'session_peak_cuda_allocated_bytes':torch.cuda.max_memory_allocated(device) if device.type=='cuda' else None,
         'session_peak_cuda_reserved_bytes':torch.cuda.max_memory_reserved(device) if device.type=='cuda' else None,
         'median_model_latency_ms':float(np.median(latencies)*1000),'records':records,
         'note':'object escala la T y metas a 0.8; new-l cambia geometría y también la descripción lingüística'}
 Path(args.output).write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf8')
if __name__=='__main__':main()
