"""Checkpoint reanudable de LoRA/cabezas: base congelada identificada por hash."""
import random
from pathlib import Path
import numpy as np
import torch


def save_state(path, *, model, optimizer, rng, completed, contract, device):
    trainable={n:p.detach().cpu().clone() for n,p in model.named_parameters() if p.requires_grad}
    if not trainable: raise ValueError('No hay parámetros entrenables')
    state={'contract':contract,'completed':completed,'trainable':trainable,'optimizer':optimizer.state_dict(),
           'numpy_rng':rng.bit_generator.state,'python_rng':random.getstate(),'torch_rng':torch.get_rng_state(),
           'cuda_rng':torch.cuda.get_rng_state(device) if device.type=='cuda' else None}
    target=Path(path);tmp=Path(str(target)+'.tmp');torch.save(state,tmp);tmp.replace(target)


def restore_state(path, *, model, optimizer, rng, contract, device):
    state=torch.load(path,map_location=device,weights_only=False)
    if state['contract']!=contract:raise ValueError('Contrato de reanudación distinto')
    params={n:p for n,p in model.named_parameters() if p.requires_grad}
    if set(params)!=set(state['trainable']):raise ValueError('Los nombres entrenables no coinciden')
    with torch.no_grad():
        for name,param in params.items():param.copy_(state['trainable'][name])
    optimizer.load_state_dict(state['optimizer']);rng.bit_generator.state=state['numpy_rng']
    random.setstate(state['python_rng']);torch.set_rng_state(state['torch_rng'].cpu())
    if device.type=='cuda':torch.cuda.set_rng_state(state['cuda_rng'].cpu(),device)
    return int(state['completed'])
