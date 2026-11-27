"""Lee el ajuste propio en Safetensors + JSON, o un checkpoint propio de entrenamiento."""
import hashlib,json
from pathlib import Path
import torch
from safetensors.torch import load_file

def load_trained_checkpoint(path):
    path=Path(path)
    if path.suffix!='.safetensors':
        # Solo checkpoints propios y de confianza: pickle puede ejecutar código.
        return torch.load(path,map_location='cpu',weights_only=False)
    metadata=json.loads(path.with_suffix('.json').read_text(encoding='utf-8'))
    with path.open('rb') as stream:sha=hashlib.file_digest(stream,'sha256').hexdigest()
    if metadata.get('format')!='oryon-smolvla-lora-v1' or metadata.get('weights_sha256')!=sha:
        raise ValueError('Metadatos o huella de pesos incompatibles')
    return {'contract':metadata['contract'],'stats':metadata['statistics'],
            'trainable':load_file(str(path),device='cpu')}
