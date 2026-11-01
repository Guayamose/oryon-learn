"""NCSN para MNIST/CIFAR-10 y FID Inception.

Dependencias: torch, torchvision, numpy, pillow y clean-fid==0.1.35.
ORYON_QUICK=1 verifica ambas ramas con pocas imágenes. ORYON_DATASET admite
mnist, cifar10 o both; ORYON_DATA_ROOT, ORYON_OUTPUT_DIR y ORYON_INCEPTION_PT
configuran datos, salida y pesos. ORYON_CIFAR_PARQUET solo se usa en quick.
"""
import copy
import csv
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


class Residual(nn.Module):
    def __init__(self, channels, embedding):
        super().__init__()
        self.norm1 = nn.GroupNorm(4, channels)
        self.conv1 = nn.Conv2d(channels, channels, 3, padding=1)
        self.condition = nn.Linear(embedding, channels)
        self.norm2 = nn.GroupNorm(4, channels)
        self.conv2 = nn.Conv2d(channels, channels, 3, padding=1)

    def forward(self, x, embedding):
        h = self.conv1(F.silu(self.norm1(x)))
        h = h + self.condition(embedding)[:, :, None, None]
        return x + self.conv2(F.silu(self.norm2(h)))


class ScoreUNet(nn.Module):
    """U-Net didáctica: misma resolución de entrada y salida, condicionada por log σ."""
    def __init__(self, channels, width=32):
        super().__init__()
        if width % 4:
            raise ValueError('La anchura debe ser múltiplo de cuatro')
        embedding = 4 * width
        self.embedding = nn.Sequential(nn.Linear(1, embedding), nn.SiLU(), nn.Linear(embedding, embedding))
        self.input = nn.Conv2d(channels, width, 3, padding=1)
        self.encoder = Residual(width, embedding)
        self.down = nn.Conv2d(width, 2 * width, 3, stride=2, padding=1)
        self.middle = Residual(2 * width, embedding)
        self.up = nn.ConvTranspose2d(2 * width, width, 4, stride=2, padding=1)
        self.merge = nn.Conv2d(2 * width, width, 3, padding=1)
        self.decoder = Residual(width, embedding)
        self.output = nn.Conv2d(width, channels, 3, padding=1)

    def forward(self, x, sigma):
        if sigma.ndim != 1 or len(sigma) != len(x) or torch.any(sigma <= 0):
            raise ValueError('sigma debe ser positiva y tener forma [B]')
        embedding = self.embedding(sigma.log()[:, None])
        skip = self.encoder(self.input(x), embedding)
        h = self.middle(self.down(skip), embedding)
        h = self.merge(torch.cat((self.up(h), skip), dim=1))
        return self.output(self.decoder(h, embedding)) / sigma[:, None, None, None]


def weighted_dsm(model, clean, sigma, noise):
    if noise.shape != clean.shape:
        raise ValueError('El ruido debe tener la misma forma que la imagen')
    scale = sigma[:, None, None, None]
    score = model(clean + scale * noise, sigma)
    # ½ E[σ² ||s + ε/σ||²], con suma por píxel y media de lote.
    return 0.5 * (scale * score + noise).square().flatten(1).sum(1).mean()


@torch.no_grad()
def update_ema(ema, model, momentum):
    if not 0 <= momentum < 1:
        raise ValueError('El factor EMA debe estar en [0,1)')
    for avg, current in zip(ema.parameters(), model.parameters(), strict=True):
        avg.mul_(momentum).add_(current, alpha=1 - momentum)
    for avg, current in zip(ema.buffers(), model.buffers(), strict=True):
        avg.copy_(current)


def noise_schedule(sigma_max, sigma_min, dim, quick=False):
    if not sigma_max > sigma_min > 0 or dim <= 0:
        raise ValueError('Se requieren extremos positivos decrecientes y dimensión válida')
    if quick:
        return np.geomspace(sigma_max, sigma_min, 3)
    # Aproximación radial de Song y Ermon (2020), técnica 2, modelo de un punto.
    def phi(x):
        return .5 * (1 + math.erf(x / math.sqrt(2)))
    def overlap(gamma):
        center = math.sqrt(2 * dim) * (gamma - 1)
        return phi(center + 3 * gamma) - phi(center - 3 * gamma)
    low, high = 1., 4.
    for _ in range(80):
        middle = (low + high) / 2
        if overlap(middle) > .5:
            low = middle
        else:
            high = middle
    levels = max(2, math.ceil(math.log(sigma_max / sigma_min) / math.log((low + high) / 2)) + 1)
    return np.geomspace(sigma_max, sigma_min, levels)


def step_for_gaussian(sigmas, steps):
    """Técnica 4: busca ε sobre rejilla con la varianza del caso de un punto."""
    if len(sigmas) < 2 or steps < 1:
        raise ValueError('Se necesitan dos niveles y al menos un paso')
    gamma = float(sigmas[0] / sigmas[1])
    candidates = np.geomspace(1e-4, 0.99, 512)  # q = ε / σ_min², 0 < q < 2
    limit = 2 / (2 - candidates)
    variance = (1 - candidates) ** (2 * steps) * (gamma ** 2 - limit) + limit
    q = float(candidates[np.argmin(abs(variance - 1))])
    return q * float(sigmas[-1]) ** 2


def annealed(model, initial, sigmas, steps, epsilon, generator):
    if len(sigmas) == 0 or steps < 1 or epsilon <= 0 or np.any(np.diff(sigmas) >= 0):
        raise ValueError('Niveles estrictamente decrecientes, pasos y ε positivos')
    x = initial.clone()
    with torch.no_grad():
        for sigma in sigmas:
            scale = float(sigma)
            alpha = epsilon * scale ** 2 / float(sigmas[-1]) ** 2
            batch_sigma = torch.full((len(x),), scale, device=x.device, dtype=x.dtype)
            for _ in range(steps):
                noise = torch.randn(x.shape, device=x.device, dtype=x.dtype, generator=generator)
                x = x + alpha * model(x, batch_sigma) + math.sqrt(2 * alpha) * noise
                if not torch.isfinite(x).all():
                    raise FloatingPointError('Una cadena de Langevin dejó de ser finita')
        final_sigma = torch.full((len(x),), float(sigmas[-1]), device=x.device, dtype=x.dtype)
        denoised = x + float(sigmas[-1]) ** 2 * model(x, final_sigma)
    return x, denoised


def low_rank_fid(real, fake):
    """FID entre gaussianas muestrales: identidad de rango bajo de m19-l11."""
    real, fake = np.asarray(real, dtype=np.float64), np.asarray(fake, dtype=np.float64)
    if real.ndim != 2 or fake.ndim != 2 or real.shape[1] != fake.shape[1] or min(len(real), len(fake)) < 2:
        raise ValueError('Se necesitan al menos dos características por conjunto')
    if not np.isfinite(real).all() or not np.isfinite(fake).all():
        raise ValueError('Las características deben ser finitas')
    x, y = real - real.mean(0), fake - fake.mean(0)
    trace_x = (x * x).sum() / (len(x) - 1)
    trace_y = (y * y).sum() / (len(y) - 1)
    cross = np.linalg.svd(x @ y.T, compute_uv=False).sum() / math.sqrt((len(x) - 1) * (len(y) - 1))
    value = float(((real.mean(0) - fake.mean(0)) ** 2).sum() + trace_x + trace_y - 2 * cross)
    if value < -1e-7 * max(1., trace_x + trace_y):
        raise ValueError('Fréchet negativo fuera de tolerancia numérica')
    return max(value, 0.)


def checks(device):
    torch.manual_seed(1601)
    model = ScoreUNet(1, 8).to(device).double()
    data = torch.rand((2, 1, 8, 8), device=device, dtype=torch.float64)
    sigma = torch.tensor([.2, .5], device=device, dtype=torch.float64)
    noise = torch.randn_like(data)
    loss = weighted_dsm(model, data, sigma, noise)
    gradient = torch.autograd.grad(loss, model.output.bias)[0][0].item()
    with torch.no_grad():
        model.output.bias[0] += 1e-5
        plus = weighted_dsm(model, data, sigma, noise).item()
        model.output.bias[0] -= 2e-5
        minus = weighted_dsm(model, data, sigma, noise).item()
        model.output.bias[0] += 1e-5
    assert abs(gradient - (plus - minus) / 2e-5) < 1e-6
    ema = copy.deepcopy(model)
    before = ema.output.bias.detach().clone()
    with torch.no_grad():
        model.output.bias.add_(2)
    update_ema(ema, model, .75)
    assert torch.allclose(ema.output.bias, before + .5)
    assert not torch.allclose(model(data, sigma), model(data, sigma.flip(0)))

    class Constant(nn.Module):
        def forward(self, x, sigma):
            return torch.ones_like(x) * 2
    start = torch.zeros((2, 1, 2, 2), device=device)
    schedule = np.array([.5, .25])
    epsilon = .001
    gen_a = torch.Generator(device=device).manual_seed(1602)
    gen_b = torch.Generator(device=device).manual_seed(1602)
    raw, clean = annealed(Constant(), start, schedule, 1, epsilon, gen_a)
    expected = start.clone()
    for s in schedule:
        alpha = epsilon * s ** 2 / schedule[-1] ** 2
        expected = expected + 2 * alpha + math.sqrt(2 * alpha) * torch.randn(
            expected.shape, device=device, generator=gen_b)
    assert torch.allclose(raw, expected) and torch.allclose(clean, raw + 2 * schedule[-1] ** 2)
    random = np.random.default_rng(1603)
    a, b = random.normal(size=(12, 4)), random.normal(size=(10, 4))
    ca, cb = np.cov(a, rowvar=False), np.cov(b, rowvar=False)
    values, vectors = np.linalg.eigh(ca)
    root = (vectors * np.sqrt(np.maximum(values, 0))) @ vectors.T
    mid = root @ cb @ root
    direct = ((a.mean(0) - b.mean(0)) ** 2).sum() + np.trace(ca) + np.trace(cb) - 2 * np.sqrt(
        np.maximum(np.linalg.eigvalsh((mid + mid.T) / 2), 0)).sum()
    assert np.allclose(low_rank_fid(a, b), direct, atol=1e-10)
    assert low_rank_fid(a, a) < 1e-10
    assert np.all(np.diff(noise_schedule(1., .01, 1024)) < 0)
    print('Controles correctos: gradiente DSM, condicionamiento, EMA, pasos, Tweedie y Fréchet.', flush=True)
    del model, ema
    if device.type == 'cuda':
        torch.cuda.empty_cache()


class ParquetCifar(Dataset):
    def __init__(self, folder, split, count):
        import pyarrow.parquet as pq
        self.images = []
        for path in sorted(Path(folder).glob(f'{split}-*.parquet')):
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

    def __getitem__(self, i):
        with Image.open(io.BytesIO(self.images[i])) as image:
            return transforms.ToTensor()(image.convert('RGB')), 0


def load_data(kind, root, quick, parquet):
    if kind == 'cifar10' and quick and parquet:
        return ParquetCifar(parquet, 'train', 64), ParquetCifar(parquet, 'test', 16)
    if kind == 'mnist':
        transform = transforms.Compose([transforms.Resize((32, 32)), transforms.ToTensor()])
        cls = datasets.MNIST
    else:
        transform, cls = transforms.ToTensor(), datasets.CIFAR10
    train = cls(root, train=True, download=True, transform=transform)
    test = cls(root, train=False, download=True, transform=transform)
    order = torch.randperm(len(train), generator=torch.Generator().manual_seed(1610)).tolist()
    return Subset(train, order[:64] if quick else order), Subset(test, range(16 if quick else len(test)))


def features(images, inception, device):
    resize = build_resizer('clean')
    result = []
    with torch.inference_mode():
        for start in range(0, len(images), 4):
            batch = images[start:start + 4]
            if batch.shape[1] == 1:
                batch = batch.repeat(1, 3, 1, 1)
            # Cuantización declarada: idéntica para reales y generadas.
            arrays = (batch.clamp(0, 1) * 255).round().to(torch.uint8).permute(0, 2, 3, 1).cpu().numpy()
            resized = np.stack([resize(array).transpose(2, 0, 1) for array in arrays])
            result.append(inception(torch.from_numpy(resized).to(device)).cpu().numpy())
    return np.concatenate(result)


def run_one(kind, root, output_root, quick, parquet, inception_path, device):
    train, test = load_data(kind, root, quick, parquet)
    channels, width = (1 if kind == 'mnist' else 3), (8 if quick else 32)
    batch_size, epochs, steps, n_eval = (8, 1, 2, 16) if quick else (64, 20, 20, 1024)
    loader = DataLoader(train, batch_size=batch_size, shuffle=True, num_workers=0,
                        generator=torch.Generator().manual_seed(1611))
    reference = torch.stack([test[i][0] for i in range(n_eval)])
    # La distancia máxima se estima con un subconjunto de train, nunca de test.
    subset = torch.stack([train[i][0].flatten() for i in range(min(len(train), 256))])
    sigma_max = float(torch.pdist(subset).max())
    sigma_min = .01
    sigmas = noise_schedule(sigma_max, sigma_min, channels * 32 * 32, quick)
    epsilon = step_for_gaussian(sigmas, steps)
    print(f'{kind}: σ máximo estimado en train {sigma_max:.4f}, σ mínimo {sigma_min}, '
          f'niveles {len(sigmas)}, pasos/nivel {steps}, ε {epsilon:.8g}', flush=True)
    torch.manual_seed(1612)
    model = ScoreUNet(channels, width).to(device)
    ema = copy.deepcopy(model).eval().requires_grad_(False)
    optimizer = torch.optim.Adam(model.parameters(), lr=.0002)
    generator = torch.Generator(device=device).manual_seed(1613)
    sigma_tensor = torch.as_tensor(sigmas.copy(), dtype=torch.float32, device=device)
    output = Path(output_root) / kind
    output.mkdir(parents=True, exist_ok=True)
    history = []
    for epoch in range(1, epochs + 1):
        total, count = 0., 0
        for clean, _ in loader:
            clean = clean.to(device)
            levels = torch.randint(len(sigmas), (len(clean),), device=device, generator=generator)
            sigma = sigma_tensor[levels]
            noise = torch.randn(clean.shape, device=device, generator=generator)
            loss = weighted_dsm(model, clean, sigma, noise)
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 10., error_if_nonfinite=True)
            optimizer.step()
            update_ema(ema, model, .999)
            total += loss.item() * len(clean)
            count += len(clean)
        history.append((epoch, total / count))
        print(f'{kind} época {epoch}: pérdida ponderada por imagen {total/count:.5f}', flush=True)
    with (output / 'history.csv').open('w', encoding='utf-8', newline='') as file:
        writer = csv.writer(file)
        writer.writerow(('epoch', 'loss'))
        writer.writerows(history)
    checkpoint = {'model': model.state_dict(), 'ema': ema.state_dict(), 'optimizer': optimizer.state_dict(),
                  'channels': channels, 'width': width, 'epochs': epochs, 'sigmas': sigmas.tolist(),
                  'steps': steps, 'epsilon': epsilon, 'dataset': kind, 'quick': quick}
    torch.save(checkpoint, output / 'ncsn.pt')
    restored = torch.load(output / 'ncsn.pt', map_location=device, weights_only=True)
    eval_model = ScoreUNet(channels, width).to(device).eval()
    eval_model.load_state_dict(restored['ema'])
    assert all(torch.equal(eval_model.state_dict()[k], ema.state_dict()[k]) for k in ema.state_dict())
    del model, ema, optimizer, restored, checkpoint, loss, clean, noise, sigma
    if device.type == 'cuda':
        torch.cuda.empty_cache()
    sample_gen = torch.Generator(device=device).manual_seed(1614)
    # Origen uniforme, como en los experimentos originales; no se declara equilibrio.
    raw_batches, final_batches = [], []
    for start in range(0, n_eval, 8 if quick else 32):
        count = min(8 if quick else 32, n_eval - start)
        initial = torch.rand((count, channels, 32, 32), device=device, generator=sample_gen)
        raw, final = annealed(eval_model, initial, sigmas, steps, epsilon, sample_gen)
        raw_batches.append(raw.cpu())
        final_batches.append(final.cpu())
    raw, final = torch.cat(raw_batches), torch.cat(final_batches)
    raw_outside = float(((raw < 0) | (raw > 1)).float().mean())
    final_outside = float(((final < 0) | (final > 1)).float().mean())
    save_image(final[:16].clamp(0, 1), output / 'samples.png', nrow=4)
    del eval_model
    if device.type == 'cuda':
        torch.cuda.empty_cache()
    path = Path(inception_path)
    if path.name != 'inception-2015-12-05.pt':
        raise ValueError('ORYON_INCEPTION_PT debe terminar en inception-2015-12-05.pt')
    if not path.is_file():
        path.parent.mkdir(parents=True, exist_ok=True)
        torch.hub.download_url_to_file(
            'https://nvlabs-fi-cdn.nvidia.com/stylegan2-ada-pytorch/pretrained/metrics/inception-2015-12-05.pt',
            str(path), progress=True)
    digest = hashlib.sha256()
    with path.open('rb') as file:
        for block in iter(lambda: file.read(1024 * 1024), b''):
            digest.update(block)
    inception = InceptionV3W(str(path.parent), download=False, resize_inside=False).to(device).eval()
    real_features = features(reference, inception, device)
    raw_features = features(raw, inception, device)
    final_features = features(final, inception, device)
    fid_raw = low_rank_fid(real_features, raw_features)
    fid_final = low_rank_fid(real_features, final_features)
    np.savez_compressed(output / 'features.npz', real=real_features, raw=raw_features, denoised=final_features)
    report = {'dataset': kind, 'quick': quick, 'reference_split': 'test',
              'n_real': n_eval, 'n_generated': n_eval, 'training_images': len(train),
              'sigma_max_from_train_subset': sigma_max, 'sigma_min': sigma_min,
              'levels': len(sigmas), 'steps_per_level': steps, 'epsilon': epsilon,
              'ema_momentum': .999, 'selection_seed': 1610, 'shuffle_seed': 1611,
              'model_seed': 1612, 'training_noise_seed': 1613, 'sampling_seed': 1614,
              'data_source': 'cifar_parquet_first_rows' if kind == 'cifar10' and parquet and quick else 'torchvision',
              'fid_inception_raw': fid_raw, 'fid_inception_denoised': fid_final,
              'fraction_outside_before_clip_raw': raw_outside,
              'fraction_outside_before_clip_denoised': final_outside,
              'extractor': 'InceptionV3W clean-fid 0.1.35, 2048 características',
              'extractor_sha256': digest.hexdigest(),
              'preprocessing': 'recorte [0,1], cuantización uint8, replicar canal MNIST y resize clean bicúbico a 299',
              'torch_version': str(torch.__version__), 'numpy_version': np.__version__}
    (output / 'evaluation.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'{kind}: FID Inception {n_eval} test / {n_eval} generadas: antes {fid_raw:.5f}, '
          f'después {fid_final:.5f}; fuera de [0,1] antes {raw_outside:.4f}, después {final_outside:.4f}', flush=True)
    print(f'Pesos Inception SHA256 {digest.hexdigest()}; resize clean-fid PIL float bicúbico 299×299.', flush=True)
    print('FID finito es sesgado, no es benchmark, y denoising no garantiza mejora visual ni de FID.', flush=True)
    del inception, train, test, loader, raw, final
    if device.type == 'cuda':
        torch.cuda.empty_cache()


def main():
    quick = os.environ.get('ORYON_QUICK') == '1'
    kind = os.environ.get('ORYON_DATASET', 'both').lower()
    if kind not in ('mnist', 'cifar10', 'both'):
        raise ValueError('ORYON_DATASET debe ser mnist, cifar10 o both')
    root = os.environ.get('ORYON_DATA_ROOT', './data')
    output = os.environ.get('ORYON_OUTPUT_DIR', './ncsn-results')
    parquet = os.environ.get('ORYON_CIFAR_PARQUET')
    if parquet and not quick:
        raise ValueError('ORYON_CIFAR_PARQUET solo se utiliza en quick')
    # Puede descargarse del origen oficial indicado si no existe en esta ruta.
    default = Path.home() / '.cache' / 'huggingface' / 'oryon-generative-weights' / 'inception-2015-12-05.pt'
    inception = os.environ.get('ORYON_INCEPTION_PT', str(default))
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'dispositivo {device}; quick {quick}', flush=True)
    checks(device)
    for name in ('mnist', 'cifar10') if kind == 'both' else (kind,):
        run_one(name, root, output, quick, parquet, inception, device)


if __name__ == '__main__':
    main()
