"""EBM convolucional con Langevin y reinicios de búfer en MNIST o CIFAR-10.

ORYON_DATASET=mnist|cifar10|both; ORYON_DATA_ROOT y ORYON_OUTPUT_DIR;
ORYON_QUICK=1 limita el trabajo para verificarlo. Solo en quick,
ORYON_CIFAR_PARQUET puede apuntar a la caché parquet de CIFAR-10.
"""
import copy
import csv
import io
import math
import os
from pathlib import Path

import numpy as np
import torch
from PIL import Image
from torch import nn
from torch.utils.data import DataLoader, Dataset, Subset
from torchvision import datasets, transforms
from torchvision.utils import save_image

torch.set_num_threads(2)


class EnergyNet(nn.Module):
    """Red acotada más potencial cuadrático: exp(−E) es integrable en ℝ^D."""
    def __init__(self, channels, side, width=32, quadratic=0.05):
        super().__init__()
        if side % 4 or quadratic <= 0:
            raise ValueError('El lado debe ser múltiplo de cuatro y la escala positiva')
        self.channels, self.side, self.width, self.quadratic = channels, side, width, quadratic
        self.net = nn.Sequential(
            nn.Conv2d(channels, width, 3, stride=2, padding=1), nn.Tanh(),
            nn.Conv2d(width, 2 * width, 3, stride=2, padding=1), nn.Tanh(),
            nn.Flatten(), nn.Linear(2 * width * (side // 4) ** 2, 1),
        )

    def forward(self, x):
        neural = self.net(x).squeeze(1)
        confining = 0.5 * self.quadratic * x.flatten(1).square().sum(1)
        return neural + confining


def langevin(energy, x0, steps, step_size, generator, snapshots=()):
    """ULA: x' = x − h∇E/2 + √h ξ, sin proyectar ni crear grafo en θ."""
    if steps < 0 or step_size <= 0 or not math.isfinite(step_size):
        raise ValueError('El número de pasos y el tamaño de paso no son válidos')
    requested = set(snapshots)
    if any(k < 0 or k > steps for k in requested):
        raise ValueError('Los instantes deben estar entre 0 y steps')
    x = x0.detach().clone()
    saved = {0: x.clone()} if 0 in requested else {}
    for k in range(1, steps + 1):
        with torch.enable_grad():
            x = x.detach().requires_grad_(True)
            e = energy(x)
            gradient = torch.autograd.grad(e.sum(), x, create_graph=False)[0]
        with torch.no_grad():
            noise = torch.randn(x.shape, dtype=x.dtype, device=x.device, generator=generator)
            x = (x - 0.5 * step_size * gradient + math.sqrt(step_size) * noise).detach()
            if not torch.isfinite(x).all():
                raise FloatingPointError('La cadena dejó de ser finita')
            if k in requested:
                saved[k] = x.clone()
    return x.detach(), saved


class ReplayBuffer:
    def __init__(self, capacity, shape, device, generator):
        if capacity < 1:
            raise ValueError('El tamaño del búfer debe ser positivo')
        self.values = 2 * torch.rand((capacity, *shape), device=device, generator=generator) - 1

    def initialize(self, batch, generator, restart_probability=0.05):
        if batch > len(self.values) or not 0 <= restart_probability <= 1:
            raise ValueError('Lote o probabilidad de reinicio inválidos')
        indices = torch.randperm(len(self.values), device=self.values.device, generator=generator)[:batch]
        initial = self.values[indices].detach().clone()
        restart = torch.rand(batch, device=self.values.device, generator=generator) < restart_probability
        count = int(restart.sum().item())
        if count:
            fresh = 2 * torch.rand((count, *initial.shape[1:]), device=initial.device, generator=generator) - 1
            initial[restart] = fresh
        return initial, indices, restart

    def update(self, indices, values):
        with torch.no_grad():
            self.values[indices] = values.detach()


def verify(device):
    """Controles pequeños de derivadas, ruido, búfer y checkpoint."""
    torch.manual_seed(1410)
    model = EnergyNet(1, 8, width=4).to(device).double()
    x = torch.randn(2, 1, 8, 8, dtype=torch.float64, device=device, requires_grad=True)
    analytical = torch.autograd.grad(model(x).sum(), x)[0][0, 0, 3, 4]
    plus, minus = x.detach().clone(), x.detach().clone()
    plus[0, 0, 3, 4] += 1e-5
    minus[0, 0, 3, 4] -= 1e-5
    numerical = (model(plus).sum() - model(minus).sum()) / 2e-5
    assert torch.allclose(analytical, numerical, atol=1e-7, rtol=1e-5)
    gen = torch.Generator(device=device).manual_seed(1411)
    out, _ = langevin(model, x, 3, 0.01, gen)
    assert not out.requires_grad and all(parameter.grad is None for parameter in model.parameters())

    # El caso gaussiano permite contrastar cada operación y el sesgo de ULA.
    def quadratic(v):
        return 0.5 * v.flatten(1).square().sum(1)
    start = torch.tensor([[1.0], [-0.5]], device=device)
    h = 0.2
    seed = 1412
    gen_a = torch.Generator(device=device).manual_seed(seed)
    gen_b = torch.Generator(device=device).manual_seed(seed)
    one, _ = langevin(quadratic, start, 1, h, gen_a)
    manual = start - 0.5 * h * start + math.sqrt(h) * torch.randn(start.shape, device=device, generator=gen_b)
    assert torch.allclose(one, manual, atol=1e-7)
    gen = torch.Generator(device=device).manual_seed(1413)
    chain, _ = langevin(quadratic, torch.zeros(8192, 1, device=device), 80, h, gen)
    theoretical_variance = 1.0 / (1.0 - h / 4.0)
    measured_variance = chain.var(unbiased=False).item()
    assert abs(measured_variance - theoretical_variance) < 0.08

    gen = torch.Generator(device=device).manual_seed(1414)
    buf = ReplayBuffer(12, (1, 8, 8), device, gen)
    _, indices, restarted = buf.initialize(5, gen, restart_probability=1.0)
    assert restarted.all() and len(indices.unique()) == len(indices)
    replacement = torch.ones(5, 1, 8, 8, device=device)
    buf.update(indices, replacement)
    assert torch.equal(buf.values[indices], replacement)
    snapshot = {'model': copy.deepcopy(model.state_dict()), 'buffer': buf.values.detach().clone()}
    clone = EnergyNet(1, 8, width=4).to(device).double()
    clone.load_state_dict(snapshot['model'])
    assert all(torch.equal(snapshot['model'][name], value) for name, value in clone.state_dict().items())
    assert torch.equal(snapshot['buffer'], buf.values)
    print(f'Controles correctos: gradiente, paso, ausencia de grafo, búfer y estado; '
          f'varianza ULA {measured_variance:.4f}, teórica {theoretical_variance:.4f}.', flush=True)
    del model, clone, x, plus, minus, out, chain, buf, snapshot
    if device.type == 'cuda':
        torch.cuda.empty_cache()


class ParquetCifar(Dataset):
    def __init__(self, folder, split, start, count):
        import pyarrow.parquet as pq
        rows = []
        for file in sorted(Path(folder).glob(f'{split}-*.parquet')):
            for batch in pq.ParquetFile(file).iter_batches(batch_size=128, columns=['img']):
                rows.extend(batch.to_pylist())
                if len(rows) >= start + count:
                    break
            if len(rows) >= start + count:
                break
        self.rows = rows[start:start + count]
        if len(self.rows) != count:
            raise ValueError('El parquet CIFAR no contiene suficientes imágenes')

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, index):
        with Image.open(io.BytesIO(self.rows[index]['img']['bytes'])) as image:
            return transforms.PILToTensor()(image.convert('RGB')), 0


def get_data(kind, root, quick, parquet):
    if kind == 'cifar10' and quick and parquet:
        return ParquetCifar(parquet, 'train', 0, 128), ParquetCifar(parquet, 'test', 0, 32)
    cls = datasets.MNIST if kind == 'mnist' else datasets.CIFAR10
    train = cls(root, train=True, download=True, transform=transforms.PILToTensor())
    test = cls(root, train=False, download=True, transform=transforms.PILToTensor())
    indices = torch.randperm(len(train), generator=torch.Generator().manual_seed(1420)).tolist()
    return Subset(train, indices[:128] if quick else indices), Subset(test, range(32 if quick else len(test)))


def dequantize(pixels, generator, device):
    # En cada canal: entero 0..255 a una celda uniforme dentro de [−1,1].
    pixels = pixels.to(device=device, dtype=torch.float32)
    u = torch.rand(pixels.shape, dtype=pixels.dtype, device=device, generator=generator)
    return 2.0 * ((pixels + u) / 256.0) - 1.0


def describe(model, points):
    with torch.no_grad():
        energy = model(points).mean().item()
        outside = ((points < -1) | (points > 1)).float().mean().item()
        mean_square = points.square().mean().item()
    return {'energia_media': energy, 'fraccion_componentes_fuera': outside, 'media_cuadrado': mean_square}


def train_one(kind, quick, root, output_root, parquet, device):
    channels, side = (1, 28) if kind == 'mnist' else (3, 32)
    batch, width, capacity, chain_steps = (8, 8, 128, 4) if quick else (64, 32, 10000, 30)
    epochs, h, penalty = (1 if quick else 5), 0.01, 0.0001
    train, test = get_data(kind, root, quick, parquet)
    loader = DataLoader(train, batch_size=batch, shuffle=True, num_workers=0,
                        generator=torch.Generator().manual_seed(1421))
    test_loader = DataLoader(test, batch_size=batch, shuffle=False, num_workers=0)
    output = Path(output_root) / kind
    output.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(1422)
    if device.type == 'cuda':
        torch.cuda.manual_seed_all(1422)
    random = torch.Generator(device=device).manual_seed(1423)
    model = EnergyNet(channels, side, width).to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.0001)
    replay = ReplayBuffer(capacity, (channels, side, side), device, random)
    history = []
    for epoch in range(1, epochs + 1):
        model.train()
        for batch_index, (pixels, _) in enumerate(loader):
            real = dequantize(pixels, random, device)
            initial, indices, restarted = replay.initialize(len(real), random, restart_probability=0.05)
            negative, _ = langevin(model, initial, chain_steps, h, random)
            replay.update(indices, negative)
            optimizer.zero_grad(set_to_none=True)
            positive_energy, negative_energy = model(real), model(negative.detach())
            loss = (positive_energy.mean() - negative_energy.mean() +
                    penalty * (positive_energy.square().mean() + negative_energy.square().mean()))
            if not torch.isfinite(loss):
                raise FloatingPointError('La pérdida no es finita')
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 10.0, error_if_nonfinite=True)
            optimizer.step()
            history.append((epoch, batch_index, float(loss.detach()), float(positive_energy.detach().mean()),
                            float(negative_energy.detach().mean()), int(restarted.sum())))
        print(f'{kind} época {epoch}: pérdida {history[-1][2]:.4f}, '
              f'E real {history[-1][3]:.4f}, E negativa {history[-1][4]:.4f}', flush=True)
    with (output / 'entrenamiento.csv').open('w', encoding='utf-8', newline='') as file:
        writer = csv.writer(file)
        writer.writerow(('epoca', 'lote', 'perdida', 'energia_real', 'energia_negativa', 'reinicios'))
        writer.writerows(history)
    checkpoint = {'model': model.state_dict(), 'optimizer': optimizer.state_dict(),
                  'buffer': replay.values.detach().cpu(), 'dataset': kind, 'channels': channels, 'side': side,
                  'width': width, 'quadratic': model.quadratic, 'steps': chain_steps, 'step_size': h,
                  'restart_probability': 0.05, 'quick': quick, 'epoch': epochs, 'rng': random.get_state().cpu()}
    torch.save(checkpoint, output / 'ebm.pt')
    restored = torch.load(output / 'ebm.pt', map_location=device, weights_only=True)
    clone = EnergyNet(channels, side, width, restored['quadratic']).to(device)
    clone.load_state_dict(restored['model'])
    assert torch.equal(restored['buffer'].cpu(), replay.values.cpu())
    for key, value in model.state_dict().items():
        assert torch.equal(value, clone.state_dict()[key])
    del clone, restored, checkpoint
    optimizer.zero_grad(set_to_none=True)
    model.eval()
    diagnostic_rng = torch.Generator(device=device).manual_seed(1424)
    test_pixels, _ = next(iter(test_loader))
    starts = {
        'ruido': 2 * torch.rand((len(test_pixels), channels, side, side), device=device, generator=diagnostic_rng) - 1,
        'datos_test': dequantize(test_pixels, diagnostic_rng, device),
        'buffer': replay.values[:len(test_pixels)].detach().clone(),
    }
    diagnostics = []
    for name, initial in starts.items():
        _, snapshots = langevin(model, initial, 300, h, diagnostic_rng, snapshots=(0, 30, 300))
        for steps, values in snapshots.items():
            stats = describe(model, values)
            diagnostics.append({'inicio': name, 'pasos': steps, **stats})
            print(kind, name, steps, stats, flush=True)
            # Solo la visualización recorta al rango; los valores anteriores son los reales.
            save_image(((values + 1) / 2).clamp(0, 1), output / f'{name}-{steps:03d}.png', nrow=4)
    with (output / 'cadenas.csv').open('w', encoding='utf-8', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=list(diagnostics[0]))
        writer.writeheader()
        writer.writerows(diagnostics)
    print('Las cadenas largas no demuestran equilibrio; ULA tiene sesgo de paso finito.', flush=True)
    del model, optimizer, replay, train, test, loader, test_loader, starts, snapshots
    if device.type == 'cuda':
        torch.cuda.empty_cache()


def main():
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    quick = os.environ.get('ORYON_QUICK') == '1'
    kinds = os.environ.get('ORYON_DATASET', 'mnist').lower()
    if kinds not in ('mnist', 'cifar10', 'both'):
        raise ValueError('ORYON_DATASET debe ser mnist, cifar10 o both')
    parquet = os.environ.get('ORYON_CIFAR_PARQUET')
    if parquet and not quick:
        raise ValueError('ORYON_CIFAR_PARQUET solo está disponible en quick')
    root = os.environ.get('ORYON_DATA_ROOT', './data')
    output = os.environ.get('ORYON_OUTPUT_DIR', './ebm-results')
    verify(device)
    for kind in ('mnist', 'cifar10') if kinds == 'both' else (kinds,):
        train_one(kind, quick, root, output, parquet, device)


if __name__ == '__main__':
    main()
