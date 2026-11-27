"""Reconstruye un SmolVLA LoRA compartido verificando base, datos y normalización."""
import hashlib
from pathlib import Path
import numpy as np
import torch
from train_smolvla_lora import construct,config_fingerprints
from lora_utils import matching_fingerprints
from training_resume import dataset_fingerprints
from window_data import load_episodes
from smolvla_adapter import training_stats

def load_shared_lora(base,backbone,checkpoint,blue,orange,device):
 with (Path(base)/'model.safetensors').open('rb') as f:base_sha=hashlib.file_digest(f,'sha256').hexdigest()
 trained=torch.load(checkpoint,map_location='cpu',weights_only=False);c=trained['contract']
 if c['base_sha256']!=base_sha or not matching_fingerprints(c['datasets'],dataset_fingerprints([blue,orange])) or not matching_fingerprints(c['config_fingerprints'],config_fingerprints(base,backbone)):
  raise ValueError('Base, datos o configuración del checkpoint incompatibles')
 groups=[]
 for path in (blue,orange):
  info,episodes=load_episodes(path,'observation.image');a,b=map(int,info['splits']['train'].split(':'));groups.append(episodes[a:b])
 stats=training_stats(groups)
 for key in stats:
  for measure in stats[key]:
   if not np.array_equal(stats[key][measure],trained['stats'][key][measure]):raise ValueError('Estadísticas de entrenamiento incompatibles')
 if c['chunk']!=16 or c['physical_action_dims']!=2:raise ValueError('Contrato físico incompatible')
 model,names,heads=construct(base,backbone,stats,c['rank'],c['alpha'])
 if names!=c['lora_targets'] or heads!=tuple(c['trainable_heads']):raise ValueError('Arquitectura LoRA incompatible')
 params={n:p for n,p in model.named_parameters() if p.requires_grad}
 if set(params)!=set(trained['trainable']):raise ValueError('Lista de parámetros LoRA incompatible')
 with torch.no_grad():
  for name,param in params.items():param.copy_(trained['trainable'][name])
 model=model.to(device).eval()
 if next(model.model.parameters()).device.type!=torch.device(device).type:raise ValueError('Dispositivo incompatible')
 return model,c
