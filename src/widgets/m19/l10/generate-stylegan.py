"""Genera las imágenes reales del ejemplo StyleGAN2-ADA desde el checkpoint oficial.

Ejecuta con el repositorio oficial descomprimido en PYTHONPATH y pasa la ruta
del checkpoint cifar10.pkl mediante ORYON_STYLEGAN_PKL. Los kernels CUDA
personalizados se desactivan y se usa la implementación PyTorch de referencia.
"""
import json
import os
from pathlib import Path
import numpy as np
import torch
from PIL import Image
import legacy
from torch_utils.ops import bias_act, upfirdn2d

torch.set_num_threads(1)
bias_act._init = lambda: False
upfirdn2d._init = lambda: False
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
model = Path(os.environ['ORYON_STYLEGAN_PKL'])
out = Path(__file__).resolve().parent / 'stylegan-assets'
out.mkdir(exist_ok=True)
with model.open('rb') as handle:
    G = legacy.load_network_pkl(handle)['G_ema'].eval().requires_grad_(False).to(device)

seeds = [17, 29, 41]
class_id = 3
conditioning = torch.zeros([1, G.c_dim], device=device)
conditioning[:, class_id] = 1
ps = [0.0, 0.25, 0.5, 0.75, 1.0]
print('Dispositivo', device, 'resolución', G.img_resolution, 'capas W', G.num_ws, 'clase', class_id, flush=True)

@torch.inference_mode()
def synth(ws, name):
    img = G.synthesis(ws, noise_mode='const', force_fp32=True)
    pixels = (img * 127.5 + 128).clamp(0, 255).to(torch.uint8)
    pixels = pixels[0].permute(1, 2, 0).cpu().numpy()
    Image.fromarray(pixels, 'RGB').save(out / name)

with torch.inference_mode():
    styles = {}
    for seed in seeds:
        z = torch.from_numpy(np.random.RandomState(seed).randn(1, G.z_dim)).to(device)
        styles[seed] = G.mapping(z, conditioning, truncation_psi=1)
        for psi in ps:
            ws = G.mapping(z, conditioning, truncation_psi=psi)
            synth(ws, f'trunc-{seed}-{int(psi * 100):03d}.png')
    cuts = sorted(set([0, 2, 4, 6, G.num_ws]))
    assert cuts[-1] == G.num_ws and all(0 <= cut <= G.num_ws for cut in cuts)
    for a in seeds:
        for b in seeds:
            for cut in cuts:
                mixed = styles[b].clone()
                mixed[:, :cut] = styles[a][:, :cut]
                synth(mixed, f'mix-{a}-{b}-{cut}.png')
    metadata = {'checkpoint': 'cifar10.pkl', 'source': 'https://nvlabs-fi-cdn.nvidia.com/stylegan2-ada-pytorch/pretrained/cifar10.pkl',
                'license': 'NVIDIA Source Code License, non-commercial research/evaluation',
                'seeds': seeds, 'class_id': class_id, 'truncation': ps, 'cuts': cuts,
                'num_ws': G.num_ws, 'noise_mode': 'const', 'resolution': G.img_resolution}
    (out / 'metadata.json').write_text(json.dumps(metadata, indent=2), encoding='utf-8')
    print('Generadas', len(seeds) * len(ps) + len(seeds) ** 2 * len(cuts), 'imágenes', flush=True)
del G
if torch.cuda.is_available():
    torch.cuda.empty_cache()
