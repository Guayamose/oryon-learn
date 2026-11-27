"""Entrena el mensaje radial de la arena; NumPy y PyTorch, sin datos externos.

El objetivo es una ley de repulsión explícita, no datos experimentales de agua.
Los dos modelos reciben las mismas distancias, pesos iniciales y optimizador;
el modelo con ruido recibe distancias perturbadas con el objetivo limpio.
"""
import json
from pathlib import Path
import numpy as np
import torch

torch.set_num_threads(1)
torch.manual_seed(27)
rng = np.random.default_rng(27)
distance = rng.uniform(0.0, 1.0, (12000, 1)).astype('float32')
target = (1.0 - distance) ** 2
x = torch.from_numpy(distance)
y = torch.from_numpy(target)

def train(noise):
    torch.manual_seed(3)
    net = torch.nn.Sequential(torch.nn.Linear(1, 16), torch.nn.Tanh(),
                              torch.nn.Linear(16, 16), torch.nn.Tanh(),
                              torch.nn.Linear(16, 1))
    optimizer = torch.optim.Adam(net.parameters(), lr=0.003)
    generator = torch.Generator().manual_seed(51)
    for _ in range(1200):
        indices = torch.randint(len(x), (256,), generator=generator)
        perturbed = x[indices] + noise * torch.randn((256, 1), generator=generator)
        loss = (net(perturbed) - y[indices]).square().mean()
        optimizer.zero_grad(); loss.backward(); optimizer.step()
    with torch.no_grad():
        mse = (net(x) - y).square().mean().item()
    layers = [{'weight': layer.weight.detach().tolist(), 'bias': layer.bias.detach().tolist()}
              for layer in net if isinstance(layer, torch.nn.Linear)]
    return {'layers': layers, 'mse_clean': mse}

result = {'clean': train(0.0), 'noisy': train(0.06), 'seed': 27,
          'description': 'ley radial (1-r/R)^2; ruido de distancia, objetivo limpio'}
path = Path(__file__).with_name('fluid_weights.json')
path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf8')
print(json.dumps({k: result[k]['mse_clean'] for k in ('clean', 'noisy')}))
print(path)
