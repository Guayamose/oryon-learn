"""Exporta un checkpoint propio de LoRA a Safetensors y metadatos portables."""
import argparse,copy,hashlib,json,re
from pathlib import Path
import numpy as np
import torch
from safetensors.torch import save_file

def digest(path):
    with Path(path).open('rb') as stream:return hashlib.file_digest(stream,'sha256').hexdigest()

def portable_fingerprints(mapping):
    result={}
    for i,(path,sha) in enumerate(mapping.items()):
        name=str(path).replace('\\','/').rsplit('/',1)[-1]
        result[f'file-{i:03d}/{name}']=sha
    return result

def export(checkpoint,prefix):
    source=Path(checkpoint);prefix=Path(prefix)
    # El checkpoint de entrenamiento es propio y de confianza; pickle no es un formato seguro para archivos arbitrarios.
    data=torch.load(source,map_location='cpu',weights_only=False)
    contract=copy.deepcopy(data['contract'])
    for key in ('datasets','config_fingerprints'):contract[key]=portable_fingerprints(contract[key])
    stats={feature:{name:np.asarray(value).tolist() for name,value in values.items()}
           for feature,values in data['stats'].items()}
    weights=prefix.with_suffix('.safetensors');info=prefix.with_suffix('.json')
    weights.parent.mkdir(parents=True,exist_ok=True)
    save_file({k:v.detach().cpu().contiguous() for k,v in data['trainable'].items()},str(weights))
    meta={'format':'oryon-smolvla-lora-v1','weights_sha256':digest(weights),'origin_checkpoint_sha256':digest(source),
          'base_model':'lerobot/smolvla_base','base_revision':'5e8d12a6e2975b0e5e5fce7c8caf47c371d257b6',
          'base_source':'https://huggingface.co/lerobot/smolvla_base','base_license':'Apache-2.0',
          'attribution':'SmolVLA y LeRobot: equipo Hugging Face. Adaptación LoRA para Oryon Learn.',
          'description':'Adaptadores y cabezas ajustados en Push-T de dos metas; requiere el modelo base por separado.',
          'contract':contract,'statistics':stats}
    encoded=json.dumps(meta,ensure_ascii=False,indent=2)+'\n'
    if re.search(r'(?i)([a-z]:\\|/users/|/home/)',encoded):raise ValueError('Los metadatos contienen una ruta local')
    info.write_text(encoded,encoding='utf-8')
    print('Pesos',weights,'SHA-256',meta['weights_sha256']);print('Metadatos',info)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--checkpoint',required=True);p.add_argument('--out-prefix',required=True)
    a=p.parse_args();export(a.checkpoint,a.out_prefix)
