"""Ajuste LoRA de SmolVLA en dos tareas Push-T; requiere validación de hardware.

Coloca dependencias LeRobot 0.3.3, adaptador, pérdida, LoRA, simulador y lector
junto al script. Los pesos base y el tokenizador deben descargarse por separado.
"""
import argparse
import hashlib
import json
import random
import time
from pathlib import Path
import numpy as np
import torch
from draccus.parsers.decoding import decode
from safetensors.torch import load_model
from lerobot.policies.smolvla.configuration_smolvla import SmolVLAConfig
from lerobot.policies.smolvla.modeling_smolvla import SmolVLAPolicy
from smolvla_adapter import IMAGE_KEY,configure_2d,training_stats,training_loss
from lora_utils import inject_lora,recompute
from lora_resume import save_state,restore_state
from window_data import load_episodes,image_at
from language_tasks import INSTRUCTIONS
from training_resume import dataset_fingerprints


def config_fingerprints(base,backbone):
    roots=[Path(base)/'config.json',*sorted(Path(backbone).glob('*.json'))]
    if len(roots)<2:raise ValueError('Faltan config o tokenizer')
    result={}
    for path in roots:
        with path.open('rb') as f:result[str(path.resolve())]=hashlib.file_digest(f,'sha256').hexdigest()
    return result


def construct(base,backbone,stats,rank,alpha):
    root=Path(base);raw=json.loads((root/'config.json').read_text(encoding='utf-8'))
    if raw.pop('type')!='smolvla':raise ValueError('Checkpoint incompatible')
    cfg=decode(SmolVLAConfig,raw);cfg.load_vlm_weights=False;cfg.vlm_model_name=str(Path(backbone).resolve());cfg.device='cpu'
    policy=SmolVLAPolicy(cfg)
    missing,unexpected=load_model(policy,str(root/'model.safetensors'),strict=False,device='cpu')
    allowed=('normalize_inputs.','normalize_targets.','unnormalize_outputs.')
    if unexpected or any(not k.startswith(allowed) for k in missing):raise ValueError('Claves de arquitectura incompatibles')
    configure_2d(policy,stats)
    for param in policy.parameters():param.requires_grad_(False)
    names=[name for name,layer in policy.named_modules() if name.startswith('model.vlm_with_expert.lm_expert.layers.')
           and name.endswith(('.q_proj','.v_proj')) and isinstance(layer,torch.nn.Linear)]
    if not names:raise ValueError('No se encontraron proyecciones del experto para LoRA')
    inject_lora(policy,names,rank=rank,alpha=alpha)
    heads=('state_proj','action_in_proj','action_out_proj','action_time_mlp_in','action_time_mlp_out')
    for head in heads:
        for param in getattr(policy.model,head).parameters():param.requires_grad_(True)
    return policy,names,heads


def train(args):
    torch.manual_seed(args.seed);random.seed(args.seed);rng=np.random.default_rng(args.seed)
    device=torch.device(args.device);groups=[]
    for path in (args.blue,args.orange):
        info,episodes=load_episodes(path,'observation.image');start,end=map(int,info['splits']['train'].split(':'));groups.append(episodes[start:end])
    stats=training_stats(groups)
    with (Path(args.base)/'model.safetensors').open('rb') as f:base_hash=hashlib.file_digest(f,'sha256').hexdigest()
    model,names,heads=construct(args.base,args.backbone,stats,args.rank,args.alpha);model=model.to(device);model.train()
    params=[p for p in model.parameters() if p.requires_grad];opt=torch.optim.AdamW(params,lr=args.lr,weight_decay=1e-6)
    contract={'datasets':dataset_fingerprints([args.blue,args.orange]),'base_sha256':base_hash,'seed':args.seed,
              'steps':args.steps,'batch':args.batch,'accumulate':args.accumulate,'lr':args.lr,'rank':args.rank,'alpha':args.alpha,
              'config_fingerprints':config_fingerprints(args.base,args.backbone),
              'lora_targets':names,'trainable_heads':heads,'chunk':16,'physical_action_dims':2,
              'precision':'bf16-autocast' if device.type=='cuda' else 'float32','recomputation':True,
              'device_type':device.type,'torch':torch.__version__,'loss':'mse physical dimensions and valid steps'}
    resume=Path(str(args.out)+'.resume.pt');pause=Path(str(args.out)+'.pause')
    completed=restore_state(resume,model=model,optimizer=opt,rng=rng,contract=contract,device=device) if args.resume else 0
    if device.type=='cuda':torch.cuda.reset_peak_memory_stats(device)
    start=time.perf_counter();print('Parámetros entrenables',sum(p.numel() for p in params),'capas LoRA',len(names),flush=True)
    for step in range(completed,args.steps):
        opt.zero_grad(set_to_none=True);losses=[]
        for _ in range(args.accumulate):
            images,states,actions,masks,tasks=[],[],[],[],[]
            for _ in range(args.batch):
                group=int(rng.integers(2));ep=groups[group][int(rng.integers(len(groups[group])))]
                if len(ep['action'])<16:raise ValueError('Episodio demasiado corto')
                t=int(rng.integers(len(ep['action'])-15))
                images.append(image_at(ep,'observation.image',t).transpose(2,0,1).astype('float32')/255)
                states.append(ep['observation.state'][t]);actions.append(ep['action'][t:t+16]);masks.append(np.zeros(16,dtype=bool))
                tasks.append(INSTRUCTIONS['azul' if group==0 else 'naranja'])
            im,st,ac=[torch.as_tensor(np.asarray(x),device=device,dtype=torch.float32) for x in (images,states,actions)]
            pad=torch.as_tensor(np.asarray(masks),device=device,dtype=torch.bool)
            def objective(im,st,ac,pad):
                return training_loss(model,{IMAGE_KEY:im,'observation.state':st,'action':ac,'actions_id_pad':pad,'task':tasks})
            with torch.autocast(device_type='cuda',dtype=torch.bfloat16,enabled=device.type=='cuda'):
                loss=recompute(objective,im,st,ac,pad)/args.accumulate
            if not torch.isfinite(loss):raise ValueError('Pérdida no finita')
            loss.backward();losses.append(float(loss.detach()))
        torch.nn.utils.clip_grad_norm_(params,1.);opt.step()
        if step==completed or (step+1)%50==0:
            if device.type=='cuda':torch.cuda.synchronize(device)
            print('Paso',step+1,'pérdida',sum(losses),'segundos',round(time.perf_counter()-start,2),
                  'pico reservado bytes',torch.cuda.max_memory_reserved(device) if device.type=='cuda' else None,flush=True)
        stop=pause.exists()
        if (step+1)%args.save_every==0 or stop:
            save_state(resume,model=model,optimizer=opt,rng=rng,completed=step+1,contract=contract,device=device)
        if stop:pause.unlink();print('Pausa tras actualización',step+1,flush=True);return
    weights={n:p.detach().cpu().clone() for n,p in model.named_parameters() if p.requires_grad}
    result={'trainable':weights,'stats':stats,'contract':contract,
            'cuda_peak_allocated_bytes':torch.cuda.max_memory_allocated(device) if device.type=='cuda' else None,
            'cuda_peak_reserved_bytes':torch.cuda.max_memory_reserved(device) if device.type=='cuda' else None}
    target=Path(args.out);temp=Path(str(target)+'.tmp');torch.save(result,temp);temp.replace(target)
    print('Checkpoint LoRA final',target,flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--blue',required=True);p.add_argument('--orange',required=True)
    p.add_argument('--base',required=True);p.add_argument('--backbone',required=True);p.add_argument('--out',required=True)
    p.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--steps',type=int,default=1000);p.add_argument('--batch',type=int,default=1)
    p.add_argument('--accumulate',type=int,default=4);p.add_argument('--rank',type=int,default=8);p.add_argument('--alpha',type=float,default=16)
    p.add_argument('--lr',type=float,default=1e-4);p.add_argument('--seed',type=int,default=0);p.add_argument('--save-every',type=int,default=250)
    p.add_argument('--resume',action='store_true');args=p.parse_args()
    if min(args.steps,args.batch,args.accumulate,args.rank,args.save_every)<1:p.error('Los conteos deben ser positivos')
    train(args)
