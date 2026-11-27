"""Reanudar experimentos al final de una época; conserva RNG y optimizador."""
import os
import json
from pathlib import Path
import torch


class Checkpoint:
    def __init__(self, path, key, device):
        self.path=Path(path);self.key=key;self.device=device

    def load(self, model, optimizer, rng):
        if not self.path.exists(): return None
        saved=torch.load(self.path,map_location='cpu',weights_only=False)
        if saved['key']!=self.key:
            for field in ('task','epochs','batch','seed','hashes','sizes','depth','device'):
                if saved['key'].get(field)!=self.key.get(field):
                    raise ValueError('Checkpoint incompatible con la tarea, presupuesto, lote o semilla')
            return None
        model.load_state_dict(saved['model']);optimizer.load_state_dict(saved['optimizer'])
        rng.bit_generator.state=saved['numpy_rng'];torch.set_rng_state(saved['torch_rng'])
        if self.device.type=='cuda' and saved['cuda_rng'] is not None:
            torch.cuda.set_rng_state(saved['cuda_rng'],self.device)
        return saved

    def save(self, model, optimizer, rng, epoch, best, best_state, best_epoch, elapsed, peak):
        self.path.parent.mkdir(parents=True,exist_ok=True)
        state={'key':self.key,'epoch':epoch,'model':model.state_dict(),'optimizer':optimizer.state_dict(),
               'numpy_rng':rng.bit_generator.state,'torch_rng':torch.get_rng_state(),
               'cuda_rng':torch.cuda.get_rng_state(self.device) if self.device.type=='cuda' else None,
               'best':best,'best_state':best_state,'best_epoch':best_epoch,'elapsed':elapsed,'peak':peak}
        temp=self.path.with_name(self.path.name+'.tmp');torch.save(state,temp);os.replace(temp,self.path)


def gpu_start(device):
    if device.type=='cuda':torch.cuda.reset_peak_memory_stats(device);torch.cuda.synchronize(device)


def gpu_stop(device,prior_peak=0):
    if device.type=='cuda':
        torch.cuda.synchronize(device);return max(prior_peak,torch.cuda.max_memory_allocated(device))
    return 0


def save_json(path,data):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_name(path.name+'.tmp');temp.write_text(json.dumps(data,indent=2),encoding='utf-8');os.replace(temp,path)
