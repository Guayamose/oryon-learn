"""Entrenamiento candidato de SmolVLA sobre las dos tareas de lenguaje.

Borrador aún no ejecutado: comprobar carga, compatibilidad de claves, una
actualización completa y presupuestos antes de usar resultados o publicar.
"""
import argparse,ctypes,hashlib,json,os,random,sys,time
from pathlib import Path
import numpy as np
import torch
from draccus.parsers.decoding import decode
from safetensors.torch import load_model
from lerobot.policies.smolvla.configuration_smolvla import SmolVLAConfig
from lerobot.policies.smolvla.modeling_smolvla import SmolVLAPolicy
from smolvla_adapter import IMAGE_KEY,configure_2d,training_stats,training_loss
for path in ('public/data/p13/l02','public/data/p13/l06','public/data/p13/l07','public/data/p13/l09'):
    sys.path.insert(0,str(Path(path).resolve()))
from window_data import load_episodes,image_at
from language_tasks import INSTRUCTIONS
from training_resume import dataset_fingerprints,save_resume,restore_resume

def memory_guard(stage):
 # En Windows controla commit global, que puede agotarse antes de la RAM física.
 if sys.platform!='win32':return
 class MemoryStatus(ctypes.Structure):
  _fields_=[('length',ctypes.c_ulong),('load',ctypes.c_ulong),('total',ctypes.c_ulonglong),('avail',ctypes.c_ulonglong),('commit',ctypes.c_ulonglong),('commit_avail',ctypes.c_ulonglong),('virtual',ctypes.c_ulonglong),('virtual_avail',ctypes.c_ulonglong),('ext',ctypes.c_ulonglong)]
 m=MemoryStatus();m.length=ctypes.sizeof(m)
 if not ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):raise OSError('No se pudo medir commit')
 free=m.commit_avail/2**30;physical=m.avail/2**30
 print('memoria',stage,'commit libre GiB',round(free,2),'RAM libre GiB',round(physical,2),flush=True)
 minimum=float(os.environ.get('ORYON_MIN_COMMIT_GIB','0'))
 if free<minimum:raise RuntimeError('Commit libre por debajo del margen solicitado')

def main():
 p=argparse.ArgumentParser();p.add_argument('--blue',required=True);p.add_argument('--orange',required=True)
 p.add_argument('--checkpoint',required=True);p.add_argument('--backbone',required=True);p.add_argument('--out',required=True)
 p.add_argument('--device',choices=('cpu','cuda'),default='cpu');p.add_argument('--steps',type=int,default=1000)
 p.add_argument('--batch',type=int,default=2);p.add_argument('--accumulate',type=int,default=4)
 p.add_argument('--save-every',type=int,default=250);p.add_argument('--seed',type=int,default=32);p.add_argument('--resume',action='store_true')
 args=p.parse_args()
 if min(args.steps,args.batch,args.accumulate,args.save_every)<1:p.error('Los presupuestos deben ser positivos')
 torch.set_num_threads(1);torch.manual_seed(args.seed);random.seed(args.seed);rng=np.random.default_rng(args.seed)
 device=torch.device(args.device)
 if device.type=='cuda' and not torch.cuda.is_available():raise RuntimeError('CUDA no disponible')
 memory_guard('inicio');groups=[]
 for path in (args.blue,args.orange):
  info,eps=load_episodes(path,'observation.image');a,b=map(int,info['splits']['train'].split(':'));groups.append(eps[a:b])
 stats=training_stats(groups)
 root=Path(args.checkpoint);raw=json.loads((root/'config.json').read_text(encoding='utf8'))
 if raw.pop('type')!='smolvla':raise ValueError('Tipo de checkpoint incompatible')
 memory_guard('antes de construir');cfg=decode(SmolVLAConfig,raw);cfg.load_vlm_weights=False;cfg.vlm_model_name=str(Path(args.backbone).resolve());cfg.device='cpu'
 model=SmolVLAPolicy(cfg)
 missing,unexpected=load_model(model,str(root/'model.safetensors'),strict=False,device='cpu')
 allowed=('normalize_inputs.','normalize_targets.','unnormalize_outputs.')
 extra=[x for x in missing if not x.startswith(allowed)]
 print('Claves ausentes (normalizadores)',sorted(missing),'inesperadas',sorted(unexpected),flush=True)
 if extra or unexpected:raise ValueError('Arquitectura del checkpoint incompatible; no continuar')
 memory_guard('pesos cargados');configure_2d(model,stats);model=model.to(device);assert next(model.model.parameters()).device.type==device.type
 opt=torch.optim.AdamW((v for v in model.parameters() if v.requires_grad),lr=1e-4,weight_decay=1e-6)
 with (root/'model.safetensors').open('rb') as f:base_hash=hashlib.file_digest(f,'sha256').hexdigest()
 contract={'datasets':dataset_fingerprints([args.blue,args.orange]),'seed':args.seed,'steps':args.steps,'batch':args.batch,
           'accumulate':args.accumulate,'checkpoint_sha256':base_hash,'physical_dims':2,'chunk':cfg.chunk_size,
           'loss':'mean sobre pasos válidos y 2 dimensiones físicas','device':device.type,'torch':torch.__version__}
 out=Path(args.out);out.parent.mkdir(parents=True,exist_ok=True);resume=Path(str(out)+'.resume.pt')
 completed=restore_resume(resume,contract=contract,model=model,optimizer=opt,rng=rng,device=device) if args.resume else 0
 model.train();start=time.perf_counter();start_free=None
 trainable=sum(v.numel() for v in model.parameters() if v.requires_grad)
 if device.type=='cuda':
  torch.cuda.synchronize();torch.cuda.reset_peak_memory_stats(device);start_free=torch.cuda.mem_get_info(device)[0]
 print('dispositivo real',next(model.model.parameters()).device,'parámetros entrenables',trainable,flush=True)
 for step in range(completed,args.steps):
  memory_guard(f'actualización {step+1}');opt.zero_grad(set_to_none=True);last=[]
  for _ in range(args.accumulate):
   ims=[];states=[];actions=[];pads=[];tasks=[]
   for _ in range(args.batch):
    group=int(rng.integers(2));ep=groups[group][int(rng.integers(len(groups[group])))]
    if len(ep['action'])<cfg.chunk_size:raise ValueError('Episodio demasiado corto para un chunk completo')
    t=int(rng.integers(len(ep['action'])-cfg.chunk_size+1));ids=np.arange(t,t+cfg.chunk_size);pad=np.zeros(cfg.chunk_size,dtype=bool)
    ims.append(image_at(ep,'observation.image',t).transpose(2,0,1).astype('float32')/255)
    states.append(ep['observation.state'][t]);actions.append(ep['action'][ids]);pads.append(pad)
    tasks.append(INSTRUCTIONS['azul' if group==0 else 'naranja'])
   batch={IMAGE_KEY:torch.as_tensor(np.asarray(ims),device=device),
          'observation.state':torch.as_tensor(np.asarray(states),device=device,dtype=torch.float32),
          'action':torch.as_tensor(np.asarray(actions),device=device,dtype=torch.float32),
          'actions_id_pad':torch.as_tensor(np.asarray(pads),device=device,dtype=torch.bool),'task':tasks}
   with torch.autocast(device_type='cuda',dtype=torch.bfloat16,enabled=device.type=='cuda'):
    loss=training_loss(model,batch)/args.accumulate
   if not torch.isfinite(loss):raise ValueError('Pérdida no finita')
   memory_guard('antes de gradientes');loss.backward();last.append(float(loss.detach()))
  memory_guard('antes de optimizador');torch.nn.utils.clip_grad_norm_((v for v in model.parameters() if v.requires_grad),1.);opt.step()
  if step==0 or (step+1)%50==0:print('actualizaciones',step+1,'loss',sum(last),'segundos',time.perf_counter()-start,flush=True)
  if (step+1)%args.save_every==0:save_resume(resume,completed=step+1,contract=contract,model=model,optimizer=opt,rng=rng,device=device)
 if device.type=='cuda':torch.cuda.synchronize()
 telemetry={'session_seconds':time.perf_counter()-start,'start_step':completed,'trainable_parameters':trainable,
            'device':str(device),'threads':torch.get_num_threads(),'precision':'bf16 autocast' if device.type=='cuda' else 'fp32',
            'cuda_name':torch.cuda.get_device_name(device) if device.type=='cuda' else None,
            'peak_allocated_bytes':torch.cuda.max_memory_allocated(device) if device.type=='cuda' else None,
            'peak_reserved_bytes':torch.cuda.max_memory_reserved(device) if device.type=='cuda' else None,
            'free_before_bytes':start_free,'free_after_bytes':torch.cuda.mem_get_info(device)[0] if device.type=='cuda' else None}
 temp=Path(str(out)+'.tmp');torch.save({'weights':model.state_dict(),'stats':stats,'contract':contract,'telemetry':telemetry},temp);temp.replace(out)
 print('Finalizado',args.steps,'telemetría',telemetry,flush=True)
if __name__=='__main__':main()
