"""VP-SDE continua en CIFAR-10, muestreo y densidad por EDO.

Usa ORYON_QUICK=1 para una verificación corta. ORYON_PREVIOUS_CKPT puede
apuntar al checkpoint linear-epsilon de m19-l18. Se necesita scipy y torch.
"""
import copy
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
from scipy.integrate import solve_ivp
from torch import nn
from torch.utils.data import Dataset, DataLoader, Subset
from torchvision import datasets, transforms
from torchvision.utils import save_image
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


def beta_at(t, beta_min, beta_max):
    return beta_min + t * (beta_max - beta_min)


def integrated_beta(t, beta_min, beta_max):
    return beta_min * t + .5 * (beta_max - beta_min) * t * t


def vp_coefficients(t, beta_min, beta_max):
    integral = integrated_beta(t, beta_min, beta_max)
    signal = torch.exp(-.5 * integral)
    noise = torch.sqrt(-torch.expm1(-integral))
    return signal, noise


def noise_prediction(model, xt, t, beta_min, beta_max, parameterization):
    """La red de m19-l18 toma el tiempo normalizado por T y predice ε o v."""
    raw = model(xt, t * 1000, 1000)
    if parameterization == 'epsilon':
        return raw
    if parameterization == 'v':
        signal, std = vp_coefficients(t, beta_min, beta_max)
        return std[:, None, None, None] * xt + signal[:, None, None, None] * raw
    raise ValueError('El checkpoint debe predecir epsilon o v')


def score(model, xt, t, beta_min, beta_max, parameterization):
    _, std = vp_coefficients(t, beta_min, beta_max)
    return -noise_prediction(model, xt, t, beta_min, beta_max, parameterization) / std[:, None, None, None]


def likelihood_loss(model, clean, t, noise, beta_min, beta_max, parameterization):
    signal, std = vp_coefficients(t, beta_min, beta_max)
    xt = signal[:, None, None, None] * clean + std[:, None, None, None] * noise
    prediction = noise_prediction(model, xt, t, beta_min, beta_max, parameterization)
    weight = beta_at(t, beta_min, beta_max) / std.square()
    return (weight[:, None, None, None] * (prediction.float() - noise).square()).mean()


@torch.no_grad()
def update_ema(ema, model, step, max_decay=.9999):
    decay = min(max_decay, (1 + step) / (10 + step))
    for avg, current in zip(ema.parameters(), model.parameters(), strict=True):
        avg.mul_(decay).add_(current, alpha=1-decay)
    for avg, current in zip(ema.buffers(), model.buffers(), strict=True):
        avg.copy_(current)


def optimizer_step(scaler, optimizer, model, ema, completed):
    old_scale = scaler.get_scale()
    scaler.step(optimizer)
    scaler.update()
    if scaler.get_scale() < old_scale:
        return completed, True
    completed += 1
    update_ema(ema, model, completed)
    return completed, False


def dequantize(images, generator, device):
    pixels = (images.to(device).float() * 255).round()
    uniform = torch.rand(pixels.shape, device=device, generator=generator)
    return 2 * ((pixels + uniform) / 256) - 1


class ParquetCifar(Dataset):
    def __init__(self, folder, split, count):
        import pyarrow.parquet as pq
        self.images, self.files_used = [], []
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

    def __getitem__(self, i):
        with Image.open(io.BytesIO(self.images[i])) as image:
            return transforms.ToTensor()(image.convert('RGB')), 0


def get_data(root, quick, parquet, n_eval):
    if quick and parquet:
        train, test = ParquetCifar(parquet, 'train', 64), ParquetCifar(parquet, 'test', n_eval)
        return train, test, {'source': 'parquet', 'train': 'primeras 64 filas',
                             'test': f'primeras {n_eval} filas', 'train_files': train.files_used,
                             'test_files': test.files_used, 'selection_seed': None}
    train = datasets.CIFAR10(root, train=True, download=True, transform=transforms.ToTensor())
    test = datasets.CIFAR10(root, train=False, download=True, transform=transforms.ToTensor())
    if quick:
        indices = torch.randperm(len(train), generator=torch.Generator().manual_seed(1910)).tolist()
        train = Subset(train, indices[:64])
    return train, Subset(test, range(n_eval)), {'source': 'torchvision CIFAR10',
            'train': '64 de una permutación' if quick else 'todos los ejemplos',
            'test': f'primeras {n_eval} filas', 'selection_seed': 1910 if quick else None}


def probability_velocity(model, xt, t, beta_min, beta_max, parameterization):
    batch_t = torch.full((len(xt),), t, device=xt.device, dtype=xt.dtype)
    return -.5 * beta_at(t, beta_min, beta_max) * (
        xt + score(model, xt, batch_t, beta_min, beta_max, parameterization))


def pc_sample(model, count, eps, steps, beta_min, beta_max, parameterization, device, seed):
    """Predictor de Euler-Maruyama inverso más corrector Langevin acotado."""
    gen = torch.Generator(device=device).manual_seed(seed)
    x = torch.randn((count, 3, 32, 32), device=device, generator=gen)
    times = np.linspace(1., eps, steps + 1)
    nfe = 0
    with torch.no_grad():
        for i in range(steps):
            current, following = float(times[i]), float(times[i+1])
            dt = current - following
            bt = beta_at(current, beta_min, beta_max)
            t = torch.full((count,), current, device=device)
            s = score(model, x, t, beta_min, beta_max, parameterization)
            nfe += 1
            z = torch.randn(x.shape, device=device, generator=gen)
            x = x + dt * (.5 * bt * x + bt * s) + math.sqrt(bt * dt) * z
            next_t = torch.full((count,), following, device=device)
            s = score(model, x, next_t, beta_min, beta_max, parameterization)
            nfe += 1
            # Paso fijo declarado; no se garantiza mezcla o mejora de calidad.
            h = .0001
            z = torch.randn(x.shape, device=device, generator=gen)
            x = x + h * s + math.sqrt(2 * h) * z
            if not torch.isfinite(x).all():
                raise FloatingPointError('El predictor-corrector dejó de ser finito')
    return x.detach().cpu(), nfe


def ode_sample(model, count, eps, beta_min, beta_max, parameterization, device, seed, rtol, atol):
    gen = torch.Generator(device=device).manual_seed(seed)
    initial = torch.randn((count, 3, 32, 32), device=device, generator=gen)
    shape = tuple(initial.shape)
    def rhs(t, flat):
        with torch.no_grad():
            x = torch.as_tensor(flat, dtype=torch.float32, device=device).reshape(shape)
            velocity = probability_velocity(model, x, t, beta_min, beta_max, parameterization)
            return velocity.detach().cpu().numpy().astype(np.float64).ravel()
    result = solve_ivp(rhs, (1., eps), initial.cpu().numpy().astype(np.float64).ravel(),
                       method='RK45', rtol=rtol, atol=atol)
    if not result.success or not np.isfinite(result.y[:, -1]).all():
        raise RuntimeError(f'Falló la EDO de generación: {result.message}')
    return torch.from_numpy(result.y[:, -1].reshape(shape)).float(), result.nfev


def ode_logdensity(model, initial, probe, eps, beta_min, beta_max, parameterization, device, rtol, atol):
    """Flujo directo de ε a 1; sonda de Hutchinson fija durante toda la trayectoria."""
    shape = tuple(initial.shape)
    if shape[0] != 1 or probe.shape != shape:
        raise ValueError('Se necesita una imagen y una sonda del mismo tamaño')
    direction = probe.to(device=device, dtype=torch.float32)
    def rhs(t, augmented):
        with torch.enable_grad():
            x = torch.as_tensor(augmented[:-1], dtype=torch.float32, device=device).reshape(shape)
            x = x.detach().requires_grad_(True)
            velocity = probability_velocity(model, x, t, beta_min, beta_max, parameterization)
            jtv = torch.autograd.grad((velocity * direction).sum(), x)[0]
            trace = (jtv * direction).sum().item()
            return np.concatenate((velocity.detach().cpu().numpy().astype(np.float64).ravel(), [trace]))
    y0 = np.concatenate((initial.detach().cpu().numpy().astype(np.float64).ravel(), [0.]))
    result = solve_ivp(rhs, (eps, 1.), y0, method='RK45', rtol=rtol, atol=atol)
    if not result.success or not np.isfinite(result.y[:, -1]).all():
        raise RuntimeError(f'Falló la EDO aumentada: {result.message}')
    final, divergence_integral = result.y[:-1, -1], result.y[-1, -1]
    prior_logp = -.5 * (np.square(final).sum() + len(final) * math.log(2 * math.pi))
    # d log p/dt = -div(v): log p_eps = log p_1 + integral div(v) dt.
    return float(prior_logp + divergence_integral), result.nfev


def logdiffexp(larger, smaller):
    return larger + torch.log(-torch.expm1(smaller - larger))


def discrete_decoder_nll(x0, mean, sigma):
    """Masa de 256 bins en [-1,1], con bins extremos semiinfinitos."""
    x, mu, std = x0.double(), mean.double(), sigma.double()
    upper, lower = (x + 1/255 - mu)/std, (x - 1/255 - mu)/std
    left = logdiffexp(torch.special.log_ndtr(upper), torch.special.log_ndtr(lower))
    right = logdiffexp(torch.special.log_ndtr(-lower), torch.special.log_ndtr(-upper))
    logp = torch.where(lower > 0, right, left)
    logp = torch.where(x <= -1 + 1e-7, torch.special.log_ndtr(upper), logp)
    logp = torch.where(x >= 1 - 1e-7, torch.special.log_ndtr(-lower), logp)
    return -logp.flatten(1).sum(1)


def discrete_elbo_bpd(model, pixels, n_steps, beta_min, beta_max, parameterization, device, seed, repeats):
    """ELBO de otra distribución: discretización VP y mismo predictor ε/v."""
    tgrid = torch.arange(n_steps + 1, device=device, dtype=torch.float64) / n_steps
    bar = torch.exp(-integrated_beta(tgrid, beta_min, beta_max))
    beta = torch.cat((torch.zeros_like(bar[:1]), 1 - bar[1:] / bar[:-1]))
    x0 = pixels.to(device).float() * 2 - 1
    gen = torch.Generator(device=device).manual_seed(seed)
    prior = .5 * (bar[-1].item() * x0.double().square() - bar[-1].item() -
                  math.log1p(-bar[-1].item()))
    prior = prior.flatten(1).sum(1)
    samples = []
    with torch.no_grad():
        for _ in range(repeats):
            idx = torch.randint(2, n_steps+1, (len(x0),), device=device, generator=gen)
            noise = torch.randn(x0.shape, device=device, generator=gen)
            b, prev = bar[idx].float(), bar[idx-1].float()
            a = b.sqrt()[:, None, None, None]
            sigma = (1-b).sqrt()[:, None, None, None]
            xt = a*x0 + sigma*noise
            predicted_noise = noise_prediction(model, xt, idx.float()/n_steps, beta_min, beta_max, parameterization)
            predicted_x0 = (xt-sigma*predicted_noise)/a
            bt = beta[idx].float()[:, None, None, None]
            before = prev[:, None, None, None]
            denom = (1-b)[:, None, None, None]
            c0 = bt * before.sqrt() / denom
            ct = (1-bt).sqrt() * (1-before) / denom
            true_mean, model_mean = c0*x0 + ct*xt, c0*predicted_x0 + ct*xt
            qvar = bt*(1-before)/denom
            kl = .5*(torch.log(bt.double()/qvar.double()) +
                     (qvar.double()+(true_mean.double()-model_mean.double()).square())/bt.double()-1)
            kl = kl.flatten(1).sum(1)
            one = torch.full((len(x0),), 1/n_steps, device=device)
            eps1 = torch.randn(x0.shape, device=device, generator=gen)
            a1 = math.sqrt(bar[1].item())
            sigma1 = math.sqrt(1-bar[1].item())
            x1 = a1*x0 + sigma1*eps1
            mean1 = (x1 - sigma1*noise_prediction(model, x1, one, beta_min, beta_max, parameterization))/a1
            decoder = discrete_decoder_nll(x0, mean1, beta[1].sqrt())
            samples.append(((prior + (n_steps-1)*kl + decoder) / (x0[0].numel()*math.log(2))).cpu().numpy())
    return np.stack(samples)


def verify(device):
    """Controles ligeros, también independientes de la red CIFAR."""
    # Normal con varianza y media no estacionarias: log densidad conocida.
    beta = 1.3
    initial_mean = np.array([1., -.5])
    initial_variance = .4
    start = np.array([.2, -.7])
    def rhs(t, state):
        decay = np.exp(-beta*t)
        mean = np.sqrt(decay)*initial_mean
        variance = decay*initial_variance + 1-decay
        s = -(state[:2]-mean)/variance
        velocity = -.5*beta*(state[:2]+s)
        divergence = -beta*(1-1/variance)
        return np.r_[velocity, divergence]
    result = solve_ivp(rhs, (0., 1.), np.r_[start, 0.], rtol=1e-9, atol=1e-9)
    m1 = np.exp(-beta/2)*initial_mean
    v1 = np.exp(-beta)*initial_variance + 1-np.exp(-beta)
    logp1 = -.5*(2*np.log(2*np.pi*v1)+np.square(result.y[:2, -1]-m1).sum()/v1)
    logp0 = -.5*(2*np.log(2*np.pi*initial_variance)+np.square(start-initial_mean).sum()/initial_variance)
    assert result.success and abs(logp1+result.y[2, -1]-logp0) < 1e-7
    # Media de las dos sondas Rademacher distintas produce la traza exacta de una matriz 2D.
    matrix = torch.tensor([[2., 3.], [-1., 4.]], device=device)
    xx = torch.tensor([[.2, -.3]], device=device, requires_grad=True)
    traces = []
    for direction in (torch.tensor([[1., 1.]], device=device), torch.tensor([[1., -1.]], device=device)):
        velocity = xx @ matrix.T
        jtv = torch.autograd.grad((velocity*direction).sum(), xx)[0]
        traces.append((jtv*direction).sum())
    assert torch.allclose(torch.stack(traces).mean(), torch.trace(matrix))
    # Para p_t=N(0,I) el score es −x y la velocidad ODE es exactamente cero.
    class Stationary(nn.Module):
        def forward(self, x, t, T):
            _, std = vp_coefficients(t / 1000, .1, 2.)
            return std[:, None, None, None] * x
    oracle = Stationary().to(device)
    ode, _ = ode_sample(oracle, 2, .05, .1, 2., 'epsilon', device, 1904, 1e-3, 1e-3)
    start_rng = torch.Generator(device=device).manual_seed(1904)
    initial = torch.randn((2, 3, 32, 32), device=device, generator=start_rng).cpu()
    assert torch.allclose(ode, initial, atol=1e-6, rtol=0)
    pc, pc_nfe = pc_sample(oracle, 32, .05, 20, .1, 2., 'epsilon', device, 1905)
    assert pc_nfe == 40
    assert abs(pc.mean().item()) < .03 and abs(pc.var().item()-1) < .08
    # Masa de los 256 bins incluso en colas extremas.
    bins = torch.linspace(-1, 1, 256, device=device, dtype=torch.float64).reshape(256, 1)
    nll = discrete_decoder_nll(bins, torch.full_like(bins, .93), torch.tensor(.2, device=device))
    assert abs(torch.exp(-nll).sum().item()-1) < 1e-12
    assert torch.isfinite(discrete_decoder_nll(bins, torch.full_like(bins, 3.), torch.tensor(.02, device=device))).all()
    with torch.device('meta'):
        full = DiffusionUNet(128)
    assert sum(p.numel() for p in full.parameters()) == 18_477_315
    print(f'Controles: logdensidad normal error {abs(logp1+result.y[2,-1]-logp0):.2g}, '
          'marginal estacionaria PC/ODE, traza, bins y 18.477.315 parámetros.', flush=True)


def main():
    quick = os.environ.get('ORYON_QUICK') == '1'
    root = os.environ.get('ORYON_DATA_ROOT', './data')
    output = Path(os.environ.get('ORYON_OUTPUT_DIR', './score-sde-results'))
    output.mkdir(parents=True, exist_ok=True)
    parquet = os.environ.get('ORYON_CIFAR_PARQUET')
    if parquet and not quick:
        raise ValueError('ORYON_CIFAR_PARQUET solo se utiliza en quick')
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'dispositivo {device}; quick {quick}', flush=True)
    verify(device)
    n_eval = 1 if quick else int(os.environ.get('ORYON_EVAL_COUNT', '2'))
    if not 1 <= n_eval <= 100:
        raise ValueError('ORYON_EVAL_COUNT debe estar entre 1 y 100')
    train, test, data_meta = get_data(root, quick, parquet, n_eval)
    beta_min, beta_max, eps = (.1, 2., .05) if quick else (.1, 20., .001)
    updates, width, microbatch, accumulation = (2, 8, 4, 1) if quick else (
        int(os.environ.get('ORYON_UPDATES', '50000')), 128, 8, 4)
    if updates < 1:
        raise ValueError('ORYON_UPDATES debe ser positivo')
    previous = os.environ.get('ORYON_PREVIOUS_CKPT')
    parameterization = 'epsilon'
    restored = None
    if previous:
        restored = torch.load(previous, map_location='cpu', weights_only=True)
        if not all(key in restored for key in ('width', 'model', 'ema', 'parameterization')):
            raise ValueError('El checkpoint no corresponde al laboratorio m19-l18')
        width = restored['width']
        parameterization = restored['parameterization']
        if parameterization not in ('epsilon', 'v'):
            raise ValueError('El checkpoint debe predecir epsilon o v')
    torch.manual_seed(1912)
    model = DiffusionUNet(width).to(device)
    if restored is not None:
        model.load_state_dict(restored['ema'])
        print(f'Inicialización desde EMA del checkpoint {previous}, ancho {width}, salida {parameterization}.', flush=True)
        del restored
    ema = copy.deepcopy(model).eval().requires_grad_(False)
    optimizer = torch.optim.AdamW(model.parameters(), lr=.0002)
    scaler = torch.amp.GradScaler('cuda', enabled=device.type == 'cuda')
    loader = DataLoader(train, batch_size=microbatch, shuffle=True, drop_last=True, num_workers=0,
                        generator=torch.Generator().manual_seed(1913))
    batches = iter(loader)
    generator = torch.Generator(device=device).manual_seed(1914)
    completed, skipped, history = 0, 0, []
    for attempt in range(1, updates+1):
        optimizer.zero_grad(set_to_none=True)
        average = 0.
        for _ in range(accumulation):
            try:
                images, _ = next(batches)
            except StopIteration:
                batches = iter(loader)
                images, _ = next(batches)
            clean = dequantize(images, generator, device)
            t = eps + (1-eps)*torch.rand((len(clean),), device=device, generator=generator)
            noise = torch.randn(clean.shape, device=device, generator=generator)
            with torch.autocast(device_type=device.type, dtype=torch.float16, enabled=device.type == 'cuda'):
                loss = likelihood_loss(model, clean, t, noise, beta_min, beta_max, parameterization)
            if not torch.isfinite(loss):
                raise FloatingPointError('La pérdida dejó de ser finita')
            scaler.scale(loss/accumulation).backward()
            average += loss.item()/accumulation
        scaler.unscale_(optimizer)
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.)
        completed, was_skipped = optimizer_step(scaler, optimizer, model, ema, completed)
        skipped += int(was_skipped)
        if attempt == 1 or attempt == updates or attempt % 500 == 0:
            history.append({'attempt': attempt, 'effective_updates': completed, 'loss': average, 'skipped': skipped})
            print(f'VP-SDE intento {attempt}: pérdida {average:.6f}, pasos AMP saltados {skipped}', flush=True)
    checkpoint = {'model': model.state_dict(), 'ema': ema.state_dict(), 'optimizer': optimizer.state_dict(),
                  'scaler': scaler.state_dict(), 'width': width, 'parameterization': parameterization,
                  'beta_min': beta_min, 'beta_max': beta_max, 'eps': eps, 'attempts': updates,
                  'effective_updates': completed, 'skipped_amp': skipped, 'previous': previous}
    torch.save(checkpoint, output / 'score-sde.pt')
    reload = torch.load(output / 'score-sde.pt', map_location=device, weights_only=True)
    assert all(torch.equal(reload['ema'][key], value) for key, value in ema.state_dict().items())
    del model, optimizer, scaler, checkpoint, reload, batches, clean, noise, loss
    ema.eval().requires_grad_(False)
    if device.type == 'cuda':
        torch.cuda.empty_cache()
    n_sample, n_steps = (2, 12) if quick else (16, 500)
    tolerance_pairs = [(0.04, 0.04), (0.02, 0.02)] if quick else [(1e-3, 1e-3), (3e-4, 3e-4)]
    pc, pc_nfe = pc_sample(ema, n_sample, eps, n_steps, beta_min, beta_max, parameterization, device, 1915)
    ode, sample_nfe = ode_sample(ema, n_sample, eps, beta_min, beta_max, parameterization,
                                 device, 1915, *tolerance_pairs[0])
    for name, images in (('pc', pc), ('ode', ode)):
        outside = float(((images < -1) | (images > 1)).float().mean())
        print(f'{name}: {n_sample} muestras, fracción fuera de [−1,1]={outside:.4f}', flush=True)
        save_image(((images+1)/2).clamp(0, 1), output / f'{name}.png', nrow=4)
    print(f'Predictor-corrector: NFE={pc_nfe} ({n_steps} predictores y {n_steps} correctores)', flush=True)
    print(f'ODE de generación: NFE={sample_nfe}, rtol=atol={tolerance_pairs[0][0]}', flush=True)
    pixels = torch.stack([test[i][0] for i in range(n_eval)])
    fixed_gen = torch.Generator(device=device).manual_seed(1916)
    dequantized = dequantize(pixels, fixed_gen, device)
    probes = 2 if quick else 3
    probe_rng = torch.Generator(device=device).manual_seed(1917)
    results = []
    for image_index in range(n_eval):
        initial = dequantized[image_index:image_index+1]
        for probe_index in range(probes):
            direction = (2*torch.randint(0, 2, initial.shape, device=device, generator=probe_rng)-1).float()
            for rtol, atol in tolerance_pairs:
                logp, nfe = ode_logdensity(ema, initial, direction, eps, beta_min, beta_max,
                                           parameterization, device, rtol, atol)
                # Cuantización uniforme de 256 valores en [-1,1]: -log2(width) = +7.
                bpd = -logp / (initial[0].numel()*math.log(2)) + 7
                results.append({'image': image_index, 'probe': probe_index, 'rtol': rtol,
                                'atol': atol, 'nfe': nfe, 'bpd': bpd})
                print(f'ODE imagen {image_index}, sonda {probe_index}, rtol={rtol}: '
                      f'bpd estimado={bpd:.6f}, NFE={nfe}', flush=True)
    summaries = []
    for image_index in range(n_eval):
        for rtol, atol in tolerance_pairs:
            values = np.array([row['bpd'] for row in results if row['image'] == image_index and row['rtol'] == rtol])
            mean = float(values.mean())
            se = float(values.std(ddof=1) / math.sqrt(len(values)))
            summaries.append({'image': image_index, 'rtol': rtol, 'bpd_mean': mean, 'probe_standard_error': se})
            print(f'ODE imagen {image_index}, rtol={rtol}: media={mean:.6f}, '
                  f'EE entre {probes} sondas={se:.6f}', flush=True)
    ddpm = discrete_elbo_bpd(ema, pixels, 20 if quick else 1000, beta_min, beta_max,
                             parameterization, device, 1918, 2 if quick else 8)
    ddpm_means = ddpm.mean(axis=1)
    print(f'DDPM discretizado, misma red, −ELBO estimado={ddpm_means.mean():.6f} bpd; '
          f'EE MC={ddpm_means.std(ddof=1)/math.sqrt(len(ddpm_means)):.6f}', flush=True)
    report = {'quick': quick, 'data_selection': data_meta, 'parameterization': parameterization,
              'source_checkpoint': previous, 'width': width, 'beta_min': beta_min, 'beta_max': beta_max,
              'eps': eps, 'attempts': updates, 'effective_updates': completed, 'skipped_amp': skipped,
              'history': history, 'n_test': n_eval, 'samples_each': n_sample, 'pc_steps': n_steps,
              'pc_corrector_step': .0001, 'pc_nfe': pc_nfe, 'sample_nfe': sample_nfe, 'ode_density_results': results,
              'ode_probe_summaries': summaries,
              'hutchinson_seed': 1917, 'dequantization_seed': 1916, 'ddpm_seed': 1918,
              'ddpm_bpd_mc_means': ddpm_means.tolist(), 'data_scaling': 'uniforme dequantizado en [-1,1], +7 bpd',
              'prior': 'normal estándar elegida; aproximación a la marginal terminal',
              'notice': 'ODE y DDPM son distribuciones diferentes pese a compartir pesos; no comparar con benchmarks sin protocolo.'}
    (output / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print('La identidad continua es exacta para el flujo definido; solver, sonda y dequantización son aproximaciones.', flush=True)
    print('ODE en ε y ELBO DDPM usan la misma red, pero definen modelos distintos y no son intercambiables.', flush=True)
    del ema, train, test, loader
    if device.type == 'cuda':
        torch.cuda.empty_cache()


if __name__ == '__main__':
    main()


