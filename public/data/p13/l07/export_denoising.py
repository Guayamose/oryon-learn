"""Guarda propuestas de acción reales en cada paso DDIM para una escena fija."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
import torch
from diffusion_model import DiffusionPolicy, cosine_alphas, ddim
from p13_pusht import TareaEmpujeT

p=argparse.ArgumentParser(); p.add_argument('--checkpoint',required=True); p.add_argument('--out',required=True)
p.add_argument('--scene-seed',type=int,default=20000); p.add_argument('--noise-seeds',type=int,nargs='+',default=[1,2,3])
p.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu'); args=p.parse_args()
device=torch.device(args.device); ck=torch.load(args.checkpoint,map_location=device,weights_only=False)
model=DiffusionPolicy().to(device); model.load_state_dict(ck['weights']); model.eval()
task=TareaEmpujeT(); task.reiniciar(args.scene_seed); obs=task.observar(True); pose=task.env.pose()
image=torch.as_tensor(obs[task.clave_imagen].transpose(2,0,1).copy(),device=device,dtype=torch.float32)[None]/255
state=torch.as_tensor((obs['observation.state']-ck['mean'])/ck['std'],device=device,dtype=torch.float32)[None]
alpha=cosine_alphas(ck['noise_steps']).to(device); samples=[]
for seed in args.noise_seeds:
    generator=torch.Generator(device=device).manual_seed(seed)
    _,trace=ddim(model,image,state,alpha,ck['horizon'],len(ck['low']),10,generator,return_trace=True)
    if not torch.isfinite(trace).all(): raise ValueError('El muestreo produjo valores no finitos')
    raw=trace[:,0].cpu().numpy()
    clipped_fraction=np.mean(np.abs(raw)>1,axis=(1,2))
    projected=(np.clip(raw,-1,1)+1)*ck['span']/2+ck['low']
    samples.append({'noise_seed':seed,'steps':projected.tolist(),'fraction_clipped':clipped_fraction.tolist()})
with open(args.checkpoint,'rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
result={'checkpoint_sha256':digest,'scene_seed':args.scene_seed,'ddim_steps':10,'agent':(task.env.agente()*1000).tolist(),
        'object':(pose[:2]*1000).tolist(),'angle':float(pose[2]),'samples':samples,
        'note':'Estados intermedios proyectados a rango de acción; no son despliegues físicos.'}
Path(args.out).write_text(json.dumps(result,indent=2),encoding='utf-8')
if task.env.renderer is not None: task.env.renderer.close()
print('Guardadas',len(samples),'muestras, 10 pasos DDIM cada una',flush=True)
