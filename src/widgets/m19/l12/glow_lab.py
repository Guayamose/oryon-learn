"""Flujo multiescala educativo: MNIST o CIFAR-10, PyTorch, sin dependencias de la lección.

ORYON_DATASET=mnist|cifar10|both; ORYON_DATA_ROOT; ORYON_OUTPUT_DIR;
ORYON_QUICK=1 para prueba corta; ORYON_RESUME para reanudar un dataset;
ORYON_EPOCHS define el número total de épocas, no las épocas adicionales.
ORYON_CIFAR_PARQUET permite verificar CIFAR con datos cacheados solo en quick.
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
from torch.nn import functional as F
from torch.utils.data import DataLoader, Dataset, Subset
from torchvision import datasets, transforms
from torchvision.utils import save_image

torch.set_num_threads(2)
LOG2 = math.log(2.0)
LOG2PI = math.log(2.0 * math.pi)


def squeeze(x):
    b, c, h, w = x.shape
    if h % 2 or w % 2:
        raise ValueError('La altura y la anchura deben ser pares')
    return x.reshape(b, c, h // 2, 2, w // 2, 2).permute(0, 1, 3, 5, 2, 4).reshape(b, c * 4, h // 2, w // 2)


def unsqueeze(x):
    b, c, h, w = x.shape
    if c % 4:
        raise ValueError('Los canales deben ser múltiplo de cuatro')
    return x.reshape(b, c // 4, 2, 2, h, w).permute(0, 1, 4, 2, 5, 3).reshape(b, c // 4, h * 2, w * 2)


class ActNorm(nn.Module):
    def __init__(self, channels):
        super().__init__()
        self.bias = nn.Parameter(torch.zeros(1, channels, 1, 1))
        self.log_scale = nn.Parameter(torch.zeros(1, channels, 1, 1))
        self.register_buffer('initialized', torch.tensor(False))

    def forward(self, x, reverse=False):
        if not bool(self.initialized):
            if reverse or not self.training:
                raise RuntimeError('ActNorm necesita inicialización con un lote de entrenamiento')
            with torch.no_grad():
                mean = x.mean((0, 2, 3), keepdim=True)
                std = x.std((0, 2, 3), unbiased=False, keepdim=True).clamp_min(1e-4)
                self.bias.copy_(-mean)
                self.log_scale.copy_(-torch.log(std))
                self.initialized.fill_(True)
        ld = x.shape[2] * x.shape[3] * self.log_scale.sum()
        if reverse:
            return x * torch.exp(-self.log_scale) - self.bias, (-ld).expand(x.shape[0])
        return (x + self.bias) * torch.exp(self.log_scale), ld.expand(x.shape[0])


class InvConv(nn.Module):
    def __init__(self, channels):
        super().__init__()
        q, _ = torch.linalg.qr(torch.randn(channels, channels))
        p, l, u = torch.linalg.lu(q)
        diagonal = torch.diagonal(u)
        self.register_buffer('permutation', p)
        self.register_buffer('diagonal_sign', diagonal.sign())
        self.register_buffer('identity', torch.eye(channels))
        self.lower = nn.Parameter(torch.tril(l, diagonal=-1))
        self.upper = nn.Parameter(torch.triu(u, diagonal=1))
        self.log_diagonal = nn.Parameter(diagonal.abs().log())

    def factors(self):
        l = torch.tril(self.lower, diagonal=-1) + self.identity
        u = torch.triu(self.upper, diagonal=1) + torch.diag(self.diagonal_sign * self.log_diagonal.exp())
        return l, u

    def matrix(self):
        l, u = self.factors()
        return self.permutation @ l @ u

    def forward(self, x, reverse=False):
        b, c, h, w = x.shape
        l, u = self.factors()
        ld = h * w * self.log_diagonal.sum()
        if reverse:
            rhs = x.permute(1, 0, 2, 3).reshape(c, -1)
            rhs = self.permutation.T @ rhs
            rhs = torch.linalg.solve_triangular(l, rhs, upper=False, unitriangular=True)
            rhs = torch.linalg.solve_triangular(u, rhs, upper=True)
            return rhs.reshape(c, b, h, w).permute(1, 0, 2, 3), (-ld).expand(b)
        weight = self.permutation @ l @ u
        return F.conv2d(x, weight[:, :, None, None]), ld.expand(b)


class Coupling(nn.Module):
    def __init__(self, channels, width):
        super().__init__()
        if channels % 2:
            raise ValueError('El acoplamiento necesita canales pares')
        half = channels // 2
        self.net = nn.Sequential(nn.Conv2d(half, width, 3, padding=1), nn.ReLU(),
                                 nn.Conv2d(width, width, 1), nn.ReLU(),
                                 nn.Conv2d(width, channels, 3, padding=1))
        nn.init.zeros_(self.net[-1].weight)
        nn.init.zeros_(self.net[-1].bias)

    def forward(self, x, reverse=False):
        a, b = x.chunk(2, dim=1)
        raw, shift = self.net(a).chunk(2, dim=1)
        scale = 1.5 * torch.tanh(raw)
        ld = scale.flatten(1).sum(1)
        if reverse:
            return torch.cat((a, (b - shift) * torch.exp(-scale)), dim=1), -ld
        return torch.cat((a, b * torch.exp(scale) + shift), dim=1), ld


class FlowStep(nn.Module):
    def __init__(self, channels, width):
        super().__init__()
        self.layers = nn.ModuleList((ActNorm(channels), InvConv(channels), Coupling(channels, width)))

    def forward(self, x, reverse=False):
        ld = x.new_zeros(x.shape[0])
        layers = reversed(self.layers) if reverse else self.layers
        for layer in layers:
            x, contribution = layer(x, reverse=reverse)
            ld = ld + contribution
        return x, ld


class MultiScaleGlow(nn.Module):
    def __init__(self, channels, steps=4, width=64):
        super().__init__()
        self.channels, self.steps, self.width = channels, steps, width
        self.first = nn.ModuleList(FlowStep(4 * channels, width) for _ in range(steps))
        self.second = nn.ModuleList(FlowStep(8 * channels, width) for _ in range(steps))

    @staticmethod
    def apply_level(x, level, reverse=False):
        ld = x.new_zeros(x.shape[0])
        for layer in reversed(level) if reverse else level:
            x, delta = layer(x, reverse=reverse)
            ld = ld + delta
        return x, ld

    def encode(self, x):
        x, logdet = self.apply_level(squeeze(x), self.first)
        z1, x = x.chunk(2, dim=1)
        z2, ld = self.apply_level(squeeze(x), self.second)
        return (z1, z2), logdet + ld

    def decode(self, latents):
        z1, z2 = latents
        x, logdet = self.apply_level(z2, self.second, reverse=True)
        x = torch.cat((z1, unsqueeze(x)), dim=1)
        x, ld = self.apply_level(x, self.first, reverse=True)
        return unsqueeze(x), logdet + ld

    def log_prob(self, x):
        zs, logdet = self.encode(x)
        log_prior = sum((-0.5 * (z.square() + LOG2PI)).flatten(1).sum(1) for z in zs)
        return log_prior + logdet

    def sample(self, batch, height, width, temperature, device):
        z1 = temperature * torch.randn(batch, 2 * self.channels, height // 2, width // 2, device=device)
        z2 = temperature * torch.randn(batch, 8 * self.channels, height // 4, width // 4, device=device)
        y, _ = self.decode((z1, z2))
        return torch.sigmoid(y)


def dequantize(pixels, noise_generator, device):
    # float64 evita que 255 + u se redondee a 256 antes de logit.
    raw = pixels.to(dtype=torch.float64, device='cpu')
    u = torch.rand(raw.shape, dtype=torch.float64, generator=noise_generator)
    v = ((raw + u) / 256.0).clamp(torch.finfo(torch.float64).eps, 1 - torch.finfo(torch.float64).eps)
    logit = torch.log(v) - torch.log1p(-v)
    log_jac = -(torch.log(v) + torch.log1p(-v)).flatten(1).sum(1)
    return logit.to(device=device, dtype=torch.float32), log_jac.to(device=device, dtype=torch.float32)


def bpd(model, pixels, noise_generator, device):
    y, log_jac = dequantize(pixels, noise_generator, device)
    dimension = pixels[0].numel()
    return 8.0 - (model.log_prob(y) + log_jac) / (dimension * LOG2)


def verify_flow(device):
    torch.manual_seed(200)
    fresh = ActNorm(2).to(device).eval()
    try:
        fresh(torch.ones(1, 2, 2, 2, device=device), reverse=True)
    except RuntimeError:
        pass
    else:
        raise AssertionError('La inversa de ActNorm no inicializada debe fallar')
    model = MultiScaleGlow(1, steps=1, width=8).to(device).double().train()
    x = torch.randn(2, 1, 4, 4, device=device, dtype=torch.float64)
    assert torch.equal(unsqueeze(squeeze(x)), x)
    model.encode(x)  # Inicializa ActNorm antes de probar un acoplamiento no trivial.
    with torch.no_grad():
        for step in list(model.first) + list(model.second):
            step.layers[2].net[-1].weight.normal_(0, 0.02)
            step.layers[2].net[-1].bias.normal_(0, 0.02)
    z, ld = model.encode(x)
    restored, inverse_ld = model.decode(z)
    assert sum(t[0].numel() for t in z) == x[0].numel()
    assert torch.allclose(restored, x, rtol=1e-8, atol=1e-8)
    assert torch.allclose(ld + inverse_ld, torch.zeros_like(ld), atol=1e-8)
    for step in list(model.first) + list(model.second):
        conv = step.layers[1]
        assert torch.allclose(torch.linalg.slogdet(conv.matrix())[1], conv.log_diagonal.sum(), atol=1e-8)
    def packed(t):
        zs, _ = model.encode(t.reshape(1, 1, 4, 4))
        return torch.cat([z.flatten() for z in zs])
    jac = torch.autograd.functional.jacobian(packed, x[0].flatten())
    assert torch.allclose(torch.linalg.slogdet(jac)[1], ld[0], atol=1e-8, rtol=1e-8)
    loss = -model.log_prob(x).mean()
    loss.backward()
    assert all(p.grad is not None and torch.isfinite(p.grad).all() for p in model.parameters())
    snapshot = copy.deepcopy(model.state_dict())
    clone = MultiScaleGlow(1, steps=1, width=8).to(device).double().train()
    clone.load_state_dict(snapshot)
    original_flags = [p.initialized.clone() for p in clone.modules() if isinstance(p, ActNorm)]
    shifted = x + 30
    clone.encode(shifted)
    assert all(bool(flag) for flag in original_flags)
    for key in snapshot:
        assert torch.equal(snapshot[key], clone.state_dict()[key])
    print('Pruebas: squeeze, inversa, suma de logdet, LU, jacobiano completo, gradientes y estado ActNorm correctos.')
    del fresh, model, clone, x, z, restored, jac, loss, snapshot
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
            raise ValueError('El parquet CIFAR no contiene el número de imágenes solicitado')
    def __len__(self):
        return len(self.rows)
    def __getitem__(self, i):
        with Image.open(io.BytesIO(self.rows[i]['img']['bytes'])) as image:
            return transforms.PILToTensor()(image.convert('RGB')), 0


def get_data(kind, root, quick, parquet):
    if kind == 'cifar10' and quick and parquet:
        return (ParquetCifar(parquet, 'train', 0, 64), ParquetCifar(parquet, 'train', 64, 32),
                ParquetCifar(parquet, 'test', 0, 32))
    cls = datasets.MNIST if kind == 'mnist' else datasets.CIFAR10
    train_all = cls(root, train=True, download=True, transform=transforms.PILToTensor())
    test_all = cls(root, train=False, download=True, transform=transforms.PILToTensor())
    indices = torch.randperm(len(train_all), generator=torch.Generator().manual_seed(311)).tolist()
    val = indices[:32 if quick else 5000]
    train = indices[32:96] if quick else indices[5000:]
    return Subset(train_all, train), Subset(train_all, val), Subset(test_all, range(32 if quick else len(test_all)))


def mean_bpd(model, loader, seed, device):
    model.eval()
    random = torch.Generator().manual_seed(seed)
    total, count = 0.0, 0
    with torch.no_grad():
        for pixels, _ in loader:
            values = bpd(model, pixels, random, device)
            if not torch.isfinite(values).all():
                raise FloatingPointError('El bpd de evaluación no es finito')
            total += values.sum().item()
            count += len(pixels)
    return total / count


def train_one(kind, device, quick, root, outroot, parquet, resume):
    channels, side = (1, 28) if kind == 'mnist' else (3, 32)
    source = 'parquet' if kind == 'cifar10' and quick and parquet else 'torchvision'
    train, val, test = get_data(kind, root, quick, parquet)
    batch, steps, width, default_epochs = (8, 1, 8, 1) if quick else (32, 4, 64, 50)
    epochs = int(os.environ.get('ORYON_EPOCHS', str(default_epochs)))
    if epochs < 1:
        raise ValueError('ORYON_EPOCHS debe ser positivo')
    output = Path(outroot) / kind
    output.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(320)
    if device.type == 'cuda':
        torch.cuda.manual_seed_all(320)
    order_rng = torch.Generator().manual_seed(321)
    noise_rng = torch.Generator().manual_seed(322)
    train_loader = DataLoader(train, batch_size=batch, shuffle=True, generator=order_rng, num_workers=0)
    val_loader = DataLoader(val, batch_size=batch, shuffle=False, num_workers=0)
    test_loader = DataLoader(test, batch_size=batch, shuffle=False, num_workers=0)
    model = MultiScaleGlow(channels, steps=steps, width=width).to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.0001)
    start, best = 0, float('inf')
    if resume:
        saved = torch.load(resume, map_location=device, weights_only=True)
        if saved['kind'] != kind or saved['config'] != [channels, steps, width] or saved['source'] != source:
            raise ValueError('El checkpoint no corresponde al conjunto o arquitectura')
        model.load_state_dict(saved['model'])
        optimizer.load_state_dict(saved['optimizer'])
        start, best = saved['epoch'], saved['best']
        order_rng.set_state(saved['order_rng'].cpu())
        noise_rng.set_state(saved['noise_rng'].cpu())
        torch.set_rng_state(saved['torch_rng'].cpu())
        if device.type == 'cuda' and saved['cuda_rng'] is not None:
            torch.cuda.set_rng_state_all([s.cpu() for s in saved['cuda_rng']])
        if epochs <= start:
            raise ValueError('ORYON_EPOCHS debe superar la época guardada para reanudar')
        if not (output / 'mejor.pt').is_file():
            raise FileNotFoundError('Para reanudar conserva mejor.pt en la carpeta de salida del conjunto')
    history = []
    for epoch in range(start + 1, epochs + 1):
        model.train()
        total, count = 0.0, 0
        for pixels, _ in train_loader:
            optimizer.zero_grad(set_to_none=True)
            loss = bpd(model, pixels, noise_rng, device).mean()
            if not torch.isfinite(loss):
                raise FloatingPointError('La pérdida no es finita')
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 5.0, error_if_nonfinite=True)
            optimizer.step()
            total += float(loss.detach()) * len(pixels)
            count += len(pixels)
        val_bpd = mean_bpd(model, val_loader, 323, device)
        print(f'{kind} época {epoch}: train={total/count:.4f} bpd, validación={val_bpd:.4f} bpd', flush=True)
        history.append((epoch, total / count, val_bpd))
        improved = val_bpd < best
        best = min(best, val_bpd)
        checkpoint = {'model': model.state_dict(), 'optimizer': optimizer.state_dict(), 'kind': kind,
                      'config': [channels, steps, width], 'epoch': epoch, 'best': best, 'quick': quick, 'source': source,
                      'order_rng': order_rng.get_state(), 'noise_rng': noise_rng.get_state(),
                      'torch_rng': torch.get_rng_state(),
                      'cuda_rng': torch.cuda.get_rng_state_all() if device.type == 'cuda' else None}
        torch.save(checkpoint, output / 'ultimo.pt')
        if improved:
            torch.save(checkpoint, output / 'mejor.pt')
    history_path = output / 'entrenamiento.csv'
    append = bool(resume) and history_path.exists()
    with history_path.open('a' if append else 'w', newline='', encoding='utf-8') as file:
        writer = csv.writer(file)
        if not append:
            writer.writerow(('epoca', 'train_bpd', 'validacion_bpd'))
        writer.writerows(history)
    saved = torch.load(output / 'mejor.pt', map_location=device, weights_only=True)
    model.load_state_dict(saved['model'])
    assert all(bool(layer.initialized) for layer in model.modules() if isinstance(layer, ActNorm))
    test_bpd = mean_bpd(model, test_loader, 324, device)
    print(f'{kind} test separado: {test_bpd:.4f} bpd estimados; checkpoint época {saved["epoch"]}', flush=True)
    model.eval()
    with torch.no_grad():
        for temperature in (0.0, 0.7, 1.0):
            torch.manual_seed(325)
            samples = model.sample(16, side, side, temperature, device)
            assert torch.isfinite(samples).all()
            save_image(samples, output / f'muestras-T{temperature:.1f}.png', nrow=4)
    del model, optimizer, train_loader, val_loader, test_loader, train, val, test, saved, checkpoint
    if device.type == 'cuda':
        torch.cuda.empty_cache()


def main():
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    quick = os.environ.get('ORYON_QUICK') == '1'
    kinds = os.environ.get('ORYON_DATASET', 'mnist').lower()
    if kinds not in ('mnist', 'cifar10', 'both'):
        raise ValueError('ORYON_DATASET debe ser mnist, cifar10 o both')
    resume = os.environ.get('ORYON_RESUME')
    if resume and kinds == 'both':
        raise ValueError('Reanuda un solo conjunto cada vez')
    parquet = os.environ.get('ORYON_CIFAR_PARQUET')
    if parquet and not quick:
        raise ValueError('ORYON_CIFAR_PARQUET está reservado a la prueba corta')
    root = os.environ.get('ORYON_DATA_ROOT', './data')
    output = os.environ.get('ORYON_OUTPUT_DIR', './glow-results')
    verify_flow(device)
    for kind in ('mnist', 'cifar10') if kinds == 'both' else (kinds,):
        train_one(kind, device, quick, root, output, parquet, resume)


if __name__ == '__main__':
    main()
