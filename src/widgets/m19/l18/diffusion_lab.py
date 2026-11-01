"""Ablación de U-Net de difusión en CIFAR-10.

Dependencias: torch, torchvision, numpy, pillow, scipy y clean-fid==0.1.35.
ORYON_QUICK=1 reduce arquitectura, datos y trabajo. ORYON_DATA_ROOT y
ORYON_OUTPUT_DIR controlan datos y resultados; ORYON_INCEPTION_PT localiza pesos.
ORYON_CIFAR_PARQUET solo reutiliza parquet en modo quick.
"""
import copy
import hashlib
import io
import json
import math
import os
from pathlib import Path

os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image
from torch import nn
from torch.utils.data import DataLoader, Dataset, Subset
from torchvision import datasets, transforms
from torchvision.utils import save_image
from cleanfid.inception_torchscript import InceptionV3W
from cleanfid.resize import build_resizer

torch.set_num_threads(2)


def groups(channels):
    return math.gcd(32, channels)


class AdaResidual(nn.Module):
    def __init__(self, channels, embedding):
        super().__init__()
        self.norm1 = nn.GroupNorm(groups(channels), channels)
        self.conv1 = nn.Conv2d(channels, channels, 3, padding=1)
        self.norm2 = nn.GroupNorm(groups(channels), channels, affine=False)
        self.condition = nn.Linear(embedding, 2 * channels)
        self.conv2 = nn.Conv2d(channels, channels, 3, padding=1)

    def forward(self, x, embedding):
        h = self.conv1(F.silu(self.norm1(x)))
        scale, shift = self.condition(embedding).chunk(2, dim=1)
        h = self.norm2(h) * (1 + scale[:, :, None, None]) + shift[:, :, None, None]
        return x + self.conv2(F.silu(h))


class SpatialAttention(nn.Module):
    """Atención de producto escalar solo en mapas de 16×16 y 8×8."""
    def __init__(self, channels, head_dim=32):
        super().__init__()
        self.heads = max(1, channels // min(head_dim, channels))
        if channels % self.heads:
            raise ValueError('Los canales deben dividirse entre las cabezas')
        self.norm = nn.GroupNorm(groups(channels), channels)
        self.qkv = nn.Conv2d(channels, 3 * channels, 1)
        self.output = nn.Conv2d(channels, channels, 1)

    def forward(self, x):
        batch, channels, height, width = x.shape
        q, k, v = self.qkv(self.norm(x)).chunk(3, dim=1)
        def arrange(z):
            return z.reshape(batch, self.heads, channels // self.heads, height * width).transpose(2, 3)
        h = F.scaled_dot_product_attention(arrange(q), arrange(k), arrange(v))
        h = h.transpose(2, 3).reshape(batch, channels, height, width)
        return x + self.output(h)


class DiffusionUNet(nn.Module):
    """CIFAR 32×32, niveles 32/16/8; ancho 128 en el modo completo."""
    def __init__(self, width=128):
        super().__init__()
        if width < 8 or width % 8:
            raise ValueError('El ancho debe ser un múltiplo de ocho')
        embedding = 4 * width
        self.width = width
        self.time = nn.Sequential(nn.Linear(width, embedding), nn.SiLU(), nn.Linear(embedding, embedding))
        self.input = nn.Conv2d(3, width, 3, padding=1)
        self.enc32a = AdaResidual(width, embedding)
        self.enc32b = AdaResidual(width, embedding)
        self.down16 = nn.Conv2d(width, 2 * width, 3, stride=2, padding=1)
        self.enc16a = AdaResidual(2 * width, embedding)
        self.enc16b = AdaResidual(2 * width, embedding)
        self.attn16_down = SpatialAttention(2 * width)
        self.down8 = nn.Conv2d(2 * width, 3 * width, 3, stride=2, padding=1)
        self.mid8a = AdaResidual(3 * width, embedding)
        self.attn8 = SpatialAttention(3 * width)
        self.mid8b = AdaResidual(3 * width, embedding)
        self.up16 = nn.ConvTranspose2d(3 * width, 2 * width, 4, stride=2, padding=1)
        self.merge16 = nn.Conv2d(4 * width, 2 * width, 1)
        self.dec16a = AdaResidual(2 * width, embedding)
        self.dec16b = AdaResidual(2 * width, embedding)
        self.attn16_up = SpatialAttention(2 * width)
        self.up32 = nn.ConvTranspose2d(2 * width, width, 4, stride=2, padding=1)
        self.merge32 = nn.Conv2d(2 * width, width, 1)
        self.dec32a = AdaResidual(width, embedding)
        self.dec32b = AdaResidual(width, embedding)
        self.out_norm = nn.GroupNorm(groups(width), width)
        self.output = nn.Conv2d(width, 3, 3, padding=1)

    def forward(self, x, t, T):
        half = self.width // 2
        freq = torch.exp(torch.linspace(0, -math.log(10000), half, device=x.device, dtype=x.dtype))
        phase = (t.to(x.dtype) * (1000. / T))[:, None] * freq[None]
        emb = self.time(torch.cat((phase.sin(), phase.cos()), dim=1))
        h = self.input(x)
        s32 = self.enc32b(self.enc32a(h, emb), emb)
        h = self.down16(s32)
        s16 = self.attn16_down(self.enc16b(self.enc16a(h, emb), emb))
        h = self.mid8a(self.down8(s16), emb)
        h = self.mid8b(self.attn8(h), emb)
        h = self.merge16(torch.cat((self.up16(h), s16), dim=1))
        h = self.attn16_up(self.dec16b(self.dec16a(h, emb), emb))
        h = self.merge32(torch.cat((self.up32(h), s32), dim=1))
        h = self.dec32b(self.dec32a(h, emb), emb)
        return self.output(F.silu(self.out_norm(h)))


def make_schedule(kind, T, device, zero_terminal=False):
    if T < 2 or kind not in ('linear', 'cosine'):
        raise ValueError('Calendario o número de pasos inválidos')
    if kind == 'linear':
        beta = torch.linspace(1e-4, .02, T, dtype=torch.float64, device=device)
    else:
        t = torch.arange(T + 1, dtype=torch.float64, device=device) / T
        f = torch.cos((t + .008) / 1.008 * math.pi / 2).square()
        beta = (1 - f[1:] / f[:-1]).clamp(max=.999)
    bar = torch.cumprod(1 - beta, dim=0)
    if zero_terminal:
        a = bar.sqrt()
        # Preserva el primer nivel ruidoso, no el índice t=0 que se añade después.
        a = (a - a[-1]) * a[0] / (a[0] - a[-1])
        bar = a.square()
        previous = torch.cat((torch.ones(1, dtype=bar.dtype, device=device), bar[:-1]))
        beta = 1 - bar / previous
    beta = torch.cat((torch.zeros(1, dtype=beta.dtype, device=device), beta))
    bar = torch.cat((torch.ones(1, dtype=bar.dtype, device=device), bar))
    previous = torch.cat((bar[:1], bar[:-1]))
    return {'T': T, 'kind': kind, 'beta': beta, 'bar': bar, 'previous': previous,
            'zero_terminal': zero_terminal}


def coeff(values, t, x):
    return values[t].to(dtype=x.dtype).reshape(-1, *([1] * (x.ndim - 1)))


def target(x0, noise, t, schedule, parameterization):
    bar = coeff(schedule['bar'], t, x0)
    if parameterization == 'epsilon':
        return noise
    if parameterization == 'v':
        return bar.sqrt() * noise - (1 - bar).sqrt() * x0
    raise ValueError('La parametrización debe ser epsilon o v')


def infer_x0(xt, prediction, t, schedule, parameterization):
    bar = coeff(schedule['bar'], t, xt)
    if parameterization == 'v':
        return bar.sqrt() * xt - (1 - bar).sqrt() * prediction
    if parameterization == 'epsilon':
        if torch.any(bar <= 0):
            raise ValueError('La predicción epsilon divide por cero con SNR terminal cero')
        return (xt - (1 - bar).sqrt() * prediction) / bar.sqrt()
    raise ValueError('La parametrización debe ser epsilon o v')


def posterior_mean(xt, x0_hat, t, schedule):
    beta = coeff(schedule['beta'], t, xt)
    bar = coeff(schedule['bar'], t, xt)
    prev = coeff(schedule['previous'], t, xt)
    return beta * prev.sqrt() / (1 - bar) * x0_hat + (1-beta).sqrt() * (1-prev) / (1-bar) * xt


def p_sample(model, xt, t, noise, schedule, parameterization):
    pred = model(xt, t, schedule['T'])
    x0_hat = infer_x0(xt, pred, t, schedule, parameterization)
    mean = posterior_mean(xt, x0_hat, t, schedule)
    beta = coeff(schedule['beta'], t, xt)
    mask = (t > 1).to(xt.dtype).reshape(-1, *([1] * (xt.ndim - 1)))
    return mean + mask * beta.sqrt() * noise


@torch.no_grad()
def update_ema(ema, model, step, max_decay=.9999):
    decay = min(max_decay, (1 + step) / (10 + step))
    for avg, current in zip(ema.parameters(), model.parameters(), strict=True):
        avg.mul_(decay).add_(current, alpha=1-decay)
    for avg, current in zip(ema.buffers(), model.buffers(), strict=True):
        avg.copy_(current)
    return decay


def optimizer_and_ema_step(scaler, optimizer, model, ema, completed):
    """No avanza EMA ni el contador si GradScaler rechaza la actualización."""
    previous_scale = scaler.get_scale()
    scaler.step(optimizer)
    scaler.update()
    skipped = scaler.get_scale() < previous_scale
    if skipped:
        return completed, True
    completed += 1
    update_ema(ema, model, completed)
    return completed, False


def low_rank_fid(real, fake):
    """Misma identidad de rango bajo empleada por la lección m19-l16."""
    real, fake = np.asarray(real, np.float64), np.asarray(fake, np.float64)
    if (real.ndim != 2 or fake.ndim != 2 or real.shape[1] != fake.shape[1] or
            min(len(real), len(fake)) < 2 or not np.isfinite(real).all() or not np.isfinite(fake).all()):
        raise ValueError('Las características deben ser finitas y compatibles')
    x, y = real - real.mean(0), fake - fake.mean(0)
    trace_x, trace_y = (x*x).sum() / (len(x)-1), (y*y).sum() / (len(y)-1)
    cross = np.linalg.svd(x @ y.T, compute_uv=False).sum() / math.sqrt((len(x)-1) * (len(y)-1))
    result = float(np.square(real.mean(0)-fake.mean(0)).sum() + trace_x + trace_y - 2 * cross)
    if result < -1e-7 * max(1., trace_x + trace_y):
        raise ValueError('Fréchet negativo fuera de tolerancia numérica')
    return max(result, 0.)


def check_all(device):
    # La cuenta se hace en meta, sin reservar la red completa en GPU o RAM.
    with torch.device('meta'):
        full = DiffusionUNet(128)
    count = sum(p.numel() for p in full.parameters())
    assert 15_000_000 <= count <= 35_000_000 and count == 18_477_315
    del full
    torch.manual_seed(1801)
    x0 = torch.randn((2, 3, 8, 8), device=device)
    noise = torch.randn_like(x0)
    for kind in ('linear', 'cosine'):
        schedule = make_schedule(kind, 20, device)
        corrected = make_schedule(kind, 20, device, zero_terminal=True)
        assert corrected['bar'][-1].item() == 0 and corrected['beta'][-1].item() == 1
        assert torch.allclose(corrected['bar'][1], schedule['bar'][1])
        assert torch.all(torch.diff(corrected['bar']) < 0)
        t = torch.tensor([7, 20], device=device, dtype=torch.long)
        abar = coeff(corrected['bar'], t, x0)
        xt = abar.sqrt() * x0 + (1 - abar).sqrt() * noise
        v = target(x0, noise, t, corrected, 'v')
        assert torch.allclose(infer_x0(xt, v, t, corrected, 'v'), x0, atol=1e-6)
        assert torch.isfinite(posterior_mean(xt, x0, t, corrected)).all()
        try:
            infer_x0(xt, noise, t, corrected, 'epsilon')
        except ValueError:
            pass
        else:
            raise AssertionError('Debe rechazarse epsilon en el extremo de SNR cero')
        t1 = torch.ones(2, device=device, dtype=torch.long)
        class Oracle(nn.Module):
            def forward(self, x, t, T):
                return torch.zeros_like(x)
        left = p_sample(Oracle(), x0, t1, torch.ones_like(x0), corrected, 'v')
        right = p_sample(Oracle(), x0, t1, -torch.ones_like(x0), corrected, 'v')
        assert torch.equal(left, right)
    # Proyección temporal AdaGN y backward genuino en la misma U-Net reducida.
    model = DiffusionUNet(8).to(device)
    model.train()
    example_t = torch.tensor([3, 10], device=device, dtype=torch.long)
    loss = model(x0, example_t, 20).square().mean()
    loss.backward()
    g = model.enc32a.condition.weight.grad
    assert g is not None and torch.isfinite(g).all() and g.abs().sum() > 0
    ema = copy.deepcopy(model).requires_grad_(False)
    before = ema.output.bias.detach().clone()
    with torch.no_grad():
        model.output.bias.add_(2)
    factor = update_ema(ema, model, 1)
    assert torch.allclose(ema.output.bias, before + 2 * (1 - factor), atol=1e-6)
    assert 0 < factor < .9999
    optimizer = torch.optim.AdamW(model.parameters(), lr=.0002)
    scaler = torch.amp.GradScaler('cuda', enabled=device.type == 'cuda')
    # GradScaler puede saltar pasos al ajustar su escala inicial; se comprueba
    # que, tras corregirla, una actualización real tenga gradientes finitos.
    for attempt in range(12):
        optimizer.zero_grad(set_to_none=True)
        with torch.autocast(device_type=device.type, dtype=torch.float16, enabled=device.type == 'cuda'):
            amp_loss = model(x0, example_t, 20).float().square().mean()
        scaler.scale(amp_loss).backward()
        scaler.unscale_(optimizer)
        finite = all(torch.isfinite(p.grad).all() for p in model.parameters() if p.grad is not None)
        scaler.step(optimizer)
        scaler.update()
        if finite:
            break
    assert finite
    # Induce desbordamiento para comprobar que no cambien ni parámetros ni EMA.
    if device.type == 'cuda':
        optimizer.zero_grad(set_to_none=True)
        with torch.autocast(device_type='cuda', dtype=torch.float16):
            deliberate = model(x0, example_t, 20).float().square().mean()
        scaler.scale(deliberate).backward()
        model.output.bias.grad.fill_(float('inf'))
        scaler.unscale_(optimizer)
        old_model = model.output.bias.detach().clone()
        old_ema = ema.output.bias.detach().clone()
        completed, skipped = optimizer_and_ema_step(scaler, optimizer, model, ema, 7)
        assert skipped and completed == 7
        assert torch.equal(model.output.bias, old_model) and torch.equal(ema.output.bias, old_ema)
    # Fréchet contra raíz simétrica en un ejemplo independiente de rango completo.
    rng = np.random.default_rng(1802)
    a, b = rng.normal(size=(12, 4)), rng.normal(size=(10, 4))
    ca, cb = np.cov(a, rowvar=False), np.cov(b, rowvar=False)
    eig, vec = np.linalg.eigh(ca)
    root = (vec * np.sqrt(np.maximum(eig, 0))) @ vec.T
    middle = root @ cb @ root
    expected = np.square(a.mean(0)-b.mean(0)).sum() + np.trace(ca) + np.trace(cb) - 2 * np.sqrt(
        np.maximum(np.linalg.eigvalsh((middle + middle.T) / 2), 0)).sum()
    assert abs(low_rank_fid(a, b) - expected) < 1e-10
    print(f'Controles: U-Net {count} parámetros, gradientes AdaGN, AMP (descensos iniciales {attempt}), '
          'salto de AMP/EMA, SNR cero, conversión y Fréchet correctos.', flush=True)
    del model, ema, optimizer
    if device.type == 'cuda':
        torch.cuda.empty_cache()


class ParquetCifar(Dataset):
    def __init__(self, folder, split, count):
        import pyarrow.parquet as pq
        self.images = []
        self.files_used = []
        for path in sorted(Path(folder).glob(f'{split}-*.parquet')):
            self.files_used.append(str(path))
            for batch in pq.ParquetFile(path).iter_batches(batch_size=128, columns=['img']):
                self.images.extend(row['img']['bytes'] for row in batch.to_pylist())
                if len(self.images) >= count:
                    break
            if len(self.images) >= count:
                break
        if len(self.images) < count:
            raise ValueError('Faltan imágenes CIFAR en parquet')
        self.images = self.images[:count]

    def __len__(self):
        return len(self.images)

    def __getitem__(self, index):
        with Image.open(io.BytesIO(self.images[index])) as image:
            return transforms.ToTensor()(image.convert('RGB')), 0


def get_data(root, quick, parquet, n_eval):
    if quick and parquet:
        train = ParquetCifar(parquet, 'train', 64)
        test = ParquetCifar(parquet, 'test', n_eval)
        metadata = {'source': 'parquet', 'train_selection': 'primeras 64 filas de train',
                    'test_selection': f'primeras {n_eval} filas de test', 'selection_seed': None,
                    'train_files_used': train.files_used, 'test_files_used': test.files_used,
                    'training_shuffle_seed': 1813}
        return train, test, metadata
    train = datasets.CIFAR10(root, train=True, download=True, transform=transforms.ToTensor())
    test = datasets.CIFAR10(root, train=False, download=True, transform=transforms.ToTensor())
    if quick:
        order = torch.randperm(len(train), generator=torch.Generator().manual_seed(1810)).tolist()
        train = Subset(train, order[:64])
    metadata = {'source': 'torchvision CIFAR10',
                'train_selection': 'primeras 64 de una permutación' if quick else 'todos los ejemplos de train',
                'test_selection': f'primeras {n_eval} filas de test',
                'selection_seed': 1810 if quick else None, 'training_shuffle_seed': 1813,
                'data_root': str(root)}
    return train, Subset(test, range(n_eval)), metadata


def inception_file():
    default = Path.home() / '.cache' / 'huggingface' / 'oryon-generative-weights' / 'inception-2015-12-05.pt'
    path = Path(os.environ.get('ORYON_INCEPTION_PT', str(default)))
    if path.name != 'inception-2015-12-05.pt':
        raise ValueError('ORYON_INCEPTION_PT debe terminar en inception-2015-12-05.pt')
    if not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        torch.hub.download_url_to_file(
            'https://nvlabs-fi-cdn.nvidia.com/stylegan2-ada-pytorch/pretrained/metrics/inception-2015-12-05.pt',
            str(path), progress=True)
    return path


def image_features(images, inception, device):
    resize = build_resizer('clean')
    output = []
    with torch.inference_mode():
        for start in range(0, len(images), 4):
            pixels = (images[start:start+4].clamp(0, 1) * 255).round().to(torch.uint8)
            arrays = pixels.permute(0, 2, 3, 1).cpu().numpy()
            resized = np.stack([resize(array).transpose(2, 0, 1) for array in arrays])
            output.append(inception(torch.from_numpy(resized).to(device)).cpu().numpy())
    return np.concatenate(output)


def sampling(model, schedule, parameterization, count, device, seed, quick):
    generator = torch.Generator(device=device).manual_seed(seed)
    samples = []
    batch = 4 if quick else 16
    model.eval()
    with torch.no_grad():
        for start in range(0, count, batch):
            size = min(batch, count - start)
            x = torch.randn((size, 3, 32, 32), device=device, generator=generator)
            for step in range(schedule['T'], 0, -1):
                t = torch.full((size,), step, device=device, dtype=torch.long)
                noise = (torch.randn(x.shape, device=device, generator=generator)
                         if step > 1 else torch.zeros_like(x))
                x = p_sample(model, x, t, noise, schedule, parameterization)
                if not torch.isfinite(x).all():
                    raise FloatingPointError('La cadena ancestral dejó de ser finita')
            samples.append(x.cpu())
    return torch.cat(samples)


def train_case(kind, parameterization, train, data_metadata, reference_features, inception_path, inception_hash, output_root,
               quick, n_eval, device, zero_terminal):
    if zero_terminal and parameterization == 'epsilon':
        raise ValueError('En SNR terminal cero ejecuta v, no la conversión singular de epsilon')
    T, width, microbatch, accumulation = (20, 8, 4, 2) if quick else (1000, 128, 8, 4)
    updates = 2 if quick else int(os.environ.get('ORYON_UPDATES', '50000'))
    if updates < 1:
        raise ValueError('ORYON_UPDATES debe ser positivo')
    schedule = make_schedule(kind, T, device, zero_terminal)
    # Mismos pesos iniciales, orden y ruido para cada caso de la ablación.
    torch.manual_seed(1812)
    model = DiffusionUNet(width).to(device)
    ema = copy.deepcopy(model).eval().requires_grad_(False)
    optimizer = torch.optim.AdamW(model.parameters(), lr=.0002)
    scaler = torch.amp.GradScaler('cuda', enabled=device.type == 'cuda')
    loader = DataLoader(train, batch_size=microbatch, shuffle=True, drop_last=True, num_workers=0,
                        generator=torch.Generator().manual_seed(1813))
    batches = iter(loader)
    generator = torch.Generator(device=device).manual_seed(1814)
    run_id = f'{kind}-{parameterization}' + ('-zero-snr' if zero_terminal else '')
    out = Path(output_root) / run_id
    out.mkdir(parents=True, exist_ok=True)
    history, skipped, completed = [], 0, 0
    if device.type == 'cuda':
        torch.cuda.reset_peak_memory_stats(device)
    for step in range(1, updates + 1):
        model.train()
        optimizer.zero_grad(set_to_none=True)
        accumulated = 0.
        for _ in range(accumulation):
            try:
                images, _ = next(batches)
            except StopIteration:
                batches = iter(loader)
                images, _ = next(batches)
            clean = images.to(device) * 2 - 1
            t = torch.randint(1, T+1, (len(clean),), device=device, generator=generator)
            noise = torch.randn(clean.shape, device=device, generator=generator)
            bar = coeff(schedule['bar'], t, clean)
            xt = bar.sqrt() * clean + (1-bar).sqrt() * noise
            truth = target(clean, noise, t, schedule, parameterization)
            with torch.autocast(device_type=device.type, dtype=torch.float16, enabled=device.type == 'cuda'):
                prediction = model(xt, t, T)
                loss = (prediction.float() - truth).square().mean()
            if not torch.isfinite(loss):
                raise FloatingPointError('La pérdida dejó de ser finita')
            scaler.scale(loss / accumulation).backward()
            accumulated += loss.item() / accumulation
        scaler.unscale_(optimizer)
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.)
        completed, was_skipped = optimizer_and_ema_step(scaler, optimizer, model, ema, completed)
        if was_skipped:
            skipped += 1
        if step == 1 or step == updates or step % 500 == 0:
            history.append({'attempt': step, 'effective_updates': completed, 'loss': accumulated, 'skipped': skipped})
            print(f'{kind}/{parameterization} paso {step}: pérdida {accumulated:.6f}, '
                  f'AMP saltados {skipped}', flush=True)
    peak = torch.cuda.max_memory_allocated(device) if device.type == 'cuda' else None
    checkpoint = {'model': model.state_dict(), 'ema': ema.state_dict(), 'optimizer': optimizer.state_dict(),
                  'scaler': scaler.state_dict(), 'width': width, 'T': T, 'schedule': kind,
                  'parameterization': parameterization, 'zero_terminal': zero_terminal,
                  'attempts': updates, 'effective_updates': completed, 'skipped': skipped, 'history': history}
    torch.save(checkpoint, out / 'diffusion.pt')
    restored = torch.load(out / 'diffusion.pt', map_location=device, weights_only=True)
    assert all(torch.equal(restored['ema'][key], value) for key, value in ema.state_dict().items())
    del checkpoint, restored, optimizer, scaler, batches
    # Las dos ramas consumen las mismas semillas, puntos iniciales y ruidos por paso.
    raw = sampling(model, schedule, parameterization, n_eval, device, 1815, quick)
    averaged = sampling(ema, schedule, parameterization, n_eval, device, 1815, quick)
    raw_outside = float(((raw < -1) | (raw > 1)).float().mean())
    ema_outside = float(((averaged < -1) | (averaged > 1)).float().mean())
    save_image(((raw[:16] + 1)/2).clamp(0, 1), out / 'raw.png', nrow=4)
    save_image(((averaged[:16] + 1)/2).clamp(0, 1), out / 'ema.png', nrow=4)
    del model, ema, clean, noise, xt, prediction, loss
    if device.type == 'cuda':
        torch.cuda.empty_cache()
    inception = InceptionV3W(str(inception_path.parent), download=False, resize_inside=False).to(device).eval()
    raw_features = image_features((raw + 1) / 2, inception, device)
    ema_features = image_features((averaged + 1) / 2, inception, device)
    raw_fid, ema_fid = low_rank_fid(reference_features, raw_features), low_rank_fid(reference_features, ema_features)
    np.savez_compressed(out / 'features.npz', reference=reference_features, raw=raw_features, ema=ema_features)
    report = {'case': f'{kind}-{parameterization}', 'run_id': run_id, 'quick': quick, 'zero_terminal': zero_terminal,
              'T': T, 'params': 18_477_315 if not quick else sum(p.numel() for p in DiffusionUNet(width).parameters()),
              'attempts': updates, 'effective_updates': completed, 'skipped_amp_updates': skipped, 'microbatch': microbatch,
              'gradient_accumulation': accumulation, 'effective_batch': microbatch * accumulation,
              'train_count': len(train), 'reference_split': 'CIFAR-10 test', 'n_real': n_eval, 'n_generated': n_eval,
              'data_selection': data_metadata,
              'initialization_seed': 1812, 'data_shuffle_seed': 1813, 'training_noise_seed': 1814,
              'sample_seed': 1815, 'history': history, 'fid_raw': raw_fid, 'fid_ema': ema_fid,
              'raw_fraction_outside_before_clip': raw_outside, 'ema_fraction_outside_before_clip': ema_outside,
              'fid_protocol': 'InceptionV3W clean-fid 0.1.35, RGB uint8, PIL float bicúbico a 299',
              'inception_sha256': inception_hash,
              'gpu_peak_allocated_bytes_training': peak, 'torch_version': str(torch.__version__)}
    (out / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'{kind}/{parameterization}: FID crudo={raw_fid:.4f}, EMA={ema_fid:.4f}; '
          f'fuera de rango crudo={raw_outside:.4f}, EMA={ema_outside:.4f}', flush=True)
    print('FID con pocas muestras es sesgado; EMA y entrenamiento breves no garantizan mejora.', flush=True)
    del inception, raw, averaged
    if device.type == 'cuda':
        torch.cuda.empty_cache()


def main():
    quick = os.environ.get('ORYON_QUICK') == '1'
    zero = os.environ.get('ORYON_ZERO_SNR') == '1'
    chosen = os.environ.get('ORYON_CASE', 'all')
    cases = [('linear', 'epsilon'), ('linear', 'v'), ('cosine', 'epsilon'), ('cosine', 'v')]
    if chosen != 'all':
        cases = [case for case in cases if '-'.join(case) == chosen]
        if not cases:
            raise ValueError('ORYON_CASE debe ser all, linear-epsilon, linear-v, cosine-epsilon o cosine-v')
    if zero and any(parameterization == 'epsilon' for _, parameterization in cases):
        raise ValueError('Para ORYON_ZERO_SNR=1 selecciona una variante v con ORYON_CASE')
    root = os.environ.get('ORYON_DATA_ROOT', './data')
    output = os.environ.get('ORYON_OUTPUT_DIR', './diffusion-ablation')
    parquet = os.environ.get('ORYON_CIFAR_PARQUET')
    if parquet and not quick:
        raise ValueError('ORYON_CIFAR_PARQUET solo se utiliza en quick')
    n_eval = 8 if quick else int(os.environ.get('ORYON_EVAL_COUNT', '1024'))
    if n_eval < 2 or n_eval > 10000:
        raise ValueError('ORYON_EVAL_COUNT debe estar entre 2 y 10000')
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'dispositivo {device}; quick {quick}; casos {cases}', flush=True)
    check_all(device)
    train, test, data_metadata = get_data(root, quick, parquet, n_eval)
    reference = torch.stack([test[i][0] for i in range(n_eval)])
    path = inception_file()
    digest = hashlib.sha256()
    with path.open('rb') as file:
        for block in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(block)
    inception_hash = digest.hexdigest()
    print(f'Inception SHA256 {inception_hash}; referencia CIFAR-10 test, n={n_eval}', flush=True)
    inception = InceptionV3W(str(path.parent), download=False, resize_inside=False).to(device).eval()
    reference_features = image_features(reference, inception, device)
    del inception
    if device.type == 'cuda':
        torch.cuda.empty_cache()
    for kind, parameterization in cases:
        train_case(kind, parameterization, train, data_metadata, reference_features, path, inception_hash, output,
                   quick, n_eval, device, zero)


if __name__ == '__main__':
    main()
