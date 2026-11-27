"""Audita un checkpoint final y su último reanudable, sin evaluar éxito."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
import torch
from window_data import load_episodes
from training_resume import dataset_fingerprints

def sha(path):
    with Path(path).open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

p=argparse.ArgumentParser()
p.add_argument('--checkpoint', required=True)
p.add_argument('--data', required=True)
p.add_argument('--task', choices=['transferencia','insercion'], required=True)
p.add_argument('--seed', type=int, required=True)
a=p.parse_args()
path=Path(a.checkpoint)
manifest=json.loads(Path(str(path)+'.manifest.json').read_text(encoding='utf-8'))
digest=sha(path)
assert digest == manifest['sha256']
ck=torch.load(path,map_location='cpu',weights_only=False)
resume_path=Path(str(path)+'.resume.pt')
resume=torch.load(resume_path,map_location='cpu',weights_only=False)
contract=ck['contract']
expected={'task':a.task,'seed':a.seed,'chunk':100,'train_episodes':50,'steps':12500,
          'batch':8,'lr':1e-4,'device_type':'cpu','lerobot':'0.3.3'}
assert all(contract.get(k)==v for k,v in expected.items())
assert contract == manifest['contract'] == resume['contract']
assert contract['dataset'] == dataset_fingerprints([a.data])
assert ck['steps']==12500 and ck['seed']==a.seed and ck['train_episodes']==50
assert 1 <= resume['completed'] <= ck['steps']
assert ck['state_dict'].keys() == resume['model'].keys()
assert all(torch.isfinite(v).all() for v in ck['state_dict'].values() if torch.is_tensor(v))
assert all(torch.isfinite(v).all() for v in resume['model'].values() if torch.is_tensor(v))
assert all(torch.isfinite(v).all() for state in resume['optimizer']['state'].values()
           for v in state.values() if torch.is_tensor(v))
assert all(resume[k] is not None for k in ('python_rng','numpy_rng','torch_rng'))
info,episodes=load_episodes(a.data,'observation.images.top')
lo,hi=map(int,info['splits']['train'].split(':'))
episodes=episodes[lo:hi][:50]
assert len(episodes)==50
for name in ('observation.state','action'):
    values=np.concatenate([e[name] for e in episodes]).astype('float32')
    std=values.std(0)
    assert np.array_equal(ck['stats'][name]['mean'].numpy(),values.mean(0))
    assert np.array_equal(ck['stats'][name]['std'].numpy(),np.where(std<1e-6,1,std))
result={'scope':'Integridad y estadísticas; no es evaluación de éxito', 'task':a.task, 'seed':a.seed,
        'steps':ck['steps'],'checkpoint_sha256':digest,'resume_sha256':sha(resume_path),
        'resume_completed':resume['completed'],'final_tensors':len(ck['state_dict']),
        'optimizer_states':len(resume['optimizer']['state']),'training_episodes':len(episodes),
        'training_rows':sum(len(e['action']) for e in episodes), 'statistics_exact':True,
        'dataset_fingerprints_match':True,'rng_present_in_resume':True}
output=Path(str(path)+'.audit.json')
output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(result,ensure_ascii=False,indent=2))
