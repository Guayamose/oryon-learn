"""Elimina rutas locales de un checkpoint textual propio, conservando sus datos.

El .pt de entrada debe ser un archivo propio de confianza. La copia conserva
los hashes de datos con nombres relativos y es compatible con el evaluador.
"""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import numpy as np
import torch

def sha(path):
    with Path(path).open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def relative_dataset_path(path):
    normalized=path.replace('\\','/')
    for color in ('blue','orange'):
        marker=f'/autor20-language-{color}/'
        if marker in normalized:
            return color+'/'+normalized.split(marker,1)[1]
    raise ValueError('Ruta de datos desconocida; no se publicará una ruta local')

def strings(x):
    if isinstance(x,str):yield x
    elif isinstance(x,dict):
        for k,v in x.items():yield from strings(k);yield from strings(v)
    elif isinstance(x,(list,tuple)):
        for v in x:yield from strings(v)

p=argparse.ArgumentParser()
p.add_argument('--input',required=True)
p.add_argument('--out',required=True)
a=p.parse_args()
source=Path(a.input);out=Path(a.out)
if source.resolve()==out.resolve():raise ValueError('No sobrescribir el checkpoint original')
source_hash=sha(source)
ck=torch.load(source,map_location='cpu',weights_only=False)
portable=copy.deepcopy(ck)
datasets=portable['contract']['datasets']
relative={relative_dataset_path(k):v for k,v in datasets.items()}
if len(relative)!=len(datasets):raise ValueError('Colisión entre rutas de datos')
portable['contract']['datasets']=relative
portable['contract']['torch']=str(portable['contract']['torch'])
if any('\\' in s or (len(s)>2 and s[1:3]==':/') for s in strings(portable)):
    raise ValueError('Queda una ruta local en el recurso')
out.parent.mkdir(parents=True,exist_ok=True)
tmp=Path(str(out)+'.tmp')
torch.save(portable,tmp)
loaded=torch.load(tmp,map_location='cpu',weights_only=False)
assert loaded['weights'].keys()==ck['weights'].keys()
assert all(torch.equal(loaded['weights'][k],ck['weights'][k]) for k in ck['weights'])
for key in ('mean','std','low','span'):
    assert np.array_equal(loaded[key],ck[key])
assert torch.equal(loaded['reference_embeddings'],ck['reference_embeddings'])
assert loaded['contract']['datasets']==relative
for key in ('steps','seed','text_model','revision','embedding_sha256','training_instructions','train_episodes'):
    assert loaded[key]==ck[key]
tmp.replace(out)
metadata={'format':'oryon-text-diffusion-portable-v1','checkpoint_sha256':sha(out),
          'original_checkpoint_sha256':source_hash,'steps':loaded['steps'],'seed':loaded['seed'],
          'train_episodes':loaded['train_episodes'],'text_model':loaded['text_model'],
          'revision':loaded['revision'],'dataset_fingerprints':relative,
          'note':'Pesos de política entrenados en Oryon Learn; el codificador MiniLM se obtiene aparte.'}
Path(str(out)+'.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({'original_sha256':source_hash,'portable_sha256':metadata['checkpoint_sha256'],
                  'weights_equal':len(ck['weights']),'stats_equal':True,'embedding_equal':True,
                  'dataset_files':len(relative)},ensure_ascii=False))
