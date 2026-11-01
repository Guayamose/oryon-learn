"""Ensayo pequeño, condicionado a gatos, con StyleGAN2-ADA y clean-fid.

Requiere ORYON_STYLEGAN_PKL, ORYON_INCEPTION_PT y ORYON_CIFAR_PARQUET;
PYTHONPATH debe incluir stylegan2-ada-pytorch y clean-fid. Ejecutar mediante
scripts/qa/gpu_run.py. El resultado de 128 imágenes no es un benchmark FID.
"""
import hashlib
import importlib.metadata
import io
import json
import os
import platform
from pathlib import Path

import numpy as np
import pyarrow
import pyarrow.parquet as pq
import scipy
import torch
import PIL
from PIL import Image
import legacy
from torch_utils.ops import bias_act, upfirdn2d
from cleanfid.inception_torchscript import InceptionV3W
from cleanfid.resize import build_resizer
from evaluation import frechet_features, polynomial_mmd2, precision_recall

torch.set_num_threads(1)
bias_act._init = lambda: False
upfirdn2d._init = lambda: False
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
model_path = Path(os.environ['ORYON_STYLEGAN_PKL'])
inception_path = Path(os.environ['ORYON_INCEPTION_PT'])
if inception_path.name != 'inception-2015-12-05.pt':
    raise ValueError('ORYON_INCEPTION_PT debe terminar en inception-2015-12-05.pt, el nombre que carga clean-fid')
folder = Path(os.environ['ORYON_CIFAR_PARQUET'])
base = Path(__file__).resolve().parent
seeds = list(range(1000, 1128))
count = len(seeds)
psis = [0.0, 0.5, 1.0]
label = 3  # CIFAR-10: cat; el generador es condicional.

def sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as file:
        for block in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(block)
    return digest.hexdigest()

def package_version(name):
    try:
        return importlib.metadata.version(name)
    except importlib.metadata.PackageNotFoundError:
        return None

def low_rank_frechet(a, b):
    """Fréchet de covarianzas muestrales, sin matriz 2048×2048."""
    a, b = np.asarray(a, dtype=np.float64), np.asarray(b, dtype=np.float64)
    x, y = a - a.mean(axis=0), b - b.mean(axis=0)
    trace_a = (x * x).sum() / (len(a) - 1)
    trace_b = (y * y).sum() / (len(b) - 1)
    cross = np.linalg.svd(x @ y.T, compute_uv=False).sum() / np.sqrt((len(a) - 1) * (len(b) - 1))
    return float(max(0.0, ((a.mean(0) - b.mean(0)) ** 2).sum() + trace_a + trace_b - 2 * cross))

# Comprobar identidad de bajo rango contra la implementación independiente.
rng = np.random.default_rng(504)
check_a, check_b = rng.normal(size=(40, 8)), rng.normal(loc=0.2, size=(37, 8))
assert np.allclose(low_rank_frechet(check_a, check_b), frechet_features(check_a, check_b), rtol=1e-8, atol=1e-8)

real_images = []
used_parquets = []
for path in sorted(folder.glob('test-*.parquet')):
    used_parquets.append(path)
    for batch in pq.ParquetFile(path).iter_batches(batch_size=256, columns=['img', 'label']):
        for row in batch.to_pylist():
            if row['label'] == label:
                with Image.open(io.BytesIO(row['img']['bytes'])) as image:
                    real_images.append(np.asarray(image.convert('RGB')).copy())
                if len(real_images) == count:
                    break
        if len(real_images) == count:
            break
    if len(real_images) == count:
        break
if len(real_images) != count:
    raise ValueError('No hay suficientes gatos en el test de CIFAR-10')

with model_path.open('rb') as file:
    generator = legacy.load_network_pkl(file)['G_ema'].eval().requires_grad_(False).to(device)
assert generator.c_dim == 10 and generator.img_resolution == 32
num_ws = int(generator.num_ws)
generated = {psi: [] for psi in psis}
with torch.inference_mode():
    for start in range(0, count, 8):
        batch_seeds = seeds[start:start + 8]
        z = torch.from_numpy(np.stack([np.random.RandomState(seed).randn(generator.z_dim)
                                       for seed in batch_seeds]).astype(np.float32)).to(device)
        condition = torch.zeros(len(batch_seeds), generator.c_dim, device=device)
        condition[:, label] = 1
        for psi in psis:
            styles = generator.mapping(z, condition, truncation_psi=psi)
            images = generator.synthesis(styles, noise_mode='const', force_fp32=True)
            pixels = (images * 127.5 + 128).clamp(0, 255).to(torch.uint8)
            generated[psi].extend(pixels.permute(0, 2, 3, 1).cpu().numpy().copy())
del generator, z, condition, styles, images, pixels
if device.type == 'cuda':
    torch.cuda.empty_cache()

resizer = build_resizer('clean')
inception = InceptionV3W(str(inception_path.parent), download=False, resize_inside=False).to(device).eval()

def features(images):
    result = []
    with torch.inference_mode():
        for start in range(0, len(images), 4):
            resized = np.stack([resizer(x).transpose(2, 0, 1) for x in images[start:start + 4]])
            batch = torch.from_numpy(resized).to(device)
            result.append(inception(batch).cpu().numpy())
    return np.concatenate(result)

real_features = features(real_images)
all_features = {'real': real_features}
rows = []
for psi in psis:
    fake_features = features(generated[psi])
    all_features[f'psi_{int(100 * psi):03d}'] = fake_features
    precision, recall = precision_recall(real_features, fake_features, k=3)
    rows.append({'psi': psi, 'fid': low_rank_frechet(real_features, fake_features),
                 'kid': polynomial_mmd2(real_features, fake_features),
                 'precision': precision, 'recall': recall})

report = {'note': 'Ensayo corto condicionado: FID sesgado y estimaciones inestables; no comparar con benchmarks publicados.',
          'source_model': 'https://nvlabs-fi-cdn.nvidia.com/stylegan2-ada-pytorch/pretrained/cifar10.pkl',
          'source_inception': 'https://nvlabs-fi-cdn.nvidia.com/stylegan2-ada-pytorch/pretrained/metrics/inception-2015-12-05.pt',
          'sha256_model': sha256(model_path), 'sha256_inception': sha256(inception_path),
          'real': 'Primeras 128 imágenes de clase 3 (gato) de CIFAR-10 test',
          'generated': '128 por psi, clase 3, mismas semillas 1000 a 1127',
          'samples_per_group': count, 'noise_mode': 'const', 'num_ws': num_ws,
          'truncation_cutoff': None, 'resizing': 'clean-fid PIL float bicubic 32 a 299',
          'real_parquets': [{'name': path.name, 'sha256': sha256(path)} for path in used_parquets],
          'versions': {'python': platform.python_version(), 'numpy': np.__version__,
                       'scipy': scipy.__version__, 'torch': torch.__version__,
                       'cuda_runtime': torch.version.cuda, 'pyarrow': pyarrow.__version__,
                       'pillow': PIL.__version__,
                       'clean_fid': package_version('clean-fid')},
          'feature_dimension': 2048, 'k': 3, 'rows': rows}
np.savez_compressed(base / 'truncation-features.npz', **all_features)
(base / 'truncation-metrics.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report, ensure_ascii=False, indent=2), flush=True)
del inception, real_features, fake_features
if device.type == 'cuda':
    torch.cuda.empty_cache()
