"""DDPM en MNIST y Fashion-MNIST, arnés en características y ELBO discreto.

ORYON_DATASET=mnist|fashion|both, ORYON_DATA_ROOT y ORYON_OUTPUT_DIR.
ORYON_QUICK=1 reduce datos, modelo, pasos y evaluación para verificar el código.
Requiere scipy para distancias entre vecinos del arnés de evaluación.
"""
import copy
import json
import math
import os
from pathlib import Path

os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
import torch
import torch.nn.functional as F
from scipy.spatial.distance import cdist
from torch import nn
from torch.utils.data import DataLoader, Subset
from torchvision import datasets, transforms
from torchvision.utils import save_image

torch.set_num_threads(2)


def schedule(steps, device):
    if steps < 2:
        raise ValueError('Se necesitan al menos dos pasos')
    # Índice cero reservado para x0: se calcula en float64 incluso con redes float32.
    beta = torch.cat((torch.zeros(1, device=device, dtype=torch.float64),
                      torch.linspace(1e-4, .02, steps, device=device, dtype=torch.float64)))
    alpha = 1 - beta
    bar = torch.cumprod(alpha, dim=0)
    previous = torch.cat((torch.ones(1, device=device, dtype=torch.float64), bar[:-1]))
    posterior_variance = torch.zeros_like(beta)
    posterior_variance[1:] = beta[1:] * (1 - previous[1:]) / (1 - bar[1:])
    return {'beta': beta, 'alpha': alpha, 'bar': bar, 'previous': previous,
            'posterior_variance': posterior_variance}


def extract(values, t, x):
    return values[t].to(dtype=x.dtype).reshape(-1, *([1] * (x.ndim - 1)))


def q_sample(x0, t, noise, diffusion):
    if noise.shape != x0.shape or t.shape != (len(x0),):
        raise ValueError('Formas incompatibles en q_sample')
    ab = extract(diffusion['bar'], t, x0)
    return ab.sqrt() * x0 + (1 - ab).sqrt() * noise


def posterior(x0, xt, t, diffusion):
    beta = extract(diffusion['beta'], t, xt)
    alpha = extract(diffusion['alpha'], t, xt)
    ab = extract(diffusion['bar'], t, xt)
    prev = extract(diffusion['previous'], t, xt)
    mean = beta * prev.sqrt() / (1 - ab) * x0 + alpha.sqrt() * (1 - prev) / (1 - ab) * xt
    variance = extract(diffusion['posterior_variance'], t, xt)
    return mean, variance


class Residual(nn.Module):
    def __init__(self, channels, embedding):
        super().__init__()
        self.norm1, self.norm2 = nn.GroupNorm(4, channels), nn.GroupNorm(4, channels)
        self.conv1 = nn.Conv2d(channels, channels, 3, padding=1)
        self.conv2 = nn.Conv2d(channels, channels, 3, padding=1)
        self.condition = nn.Linear(embedding, channels)

    def forward(self, x, embedding):
        h = self.conv1(F.silu(self.norm1(x))) + self.condition(embedding)[:, :, None, None]
        return x + self.conv2(F.silu(self.norm2(h)))


class TimeUNet(nn.Module):
    def __init__(self, width=32):
        super().__init__()
        if width % 4:
            raise ValueError('El ancho debe ser múltiplo de cuatro')
        emb = 4 * width
        self.embedding = nn.Sequential(nn.Linear(16, emb), nn.SiLU(), nn.Linear(emb, emb))
        self.input = nn.Conv2d(1, width, 3, padding=1)
        self.encoder = Residual(width, emb)
        self.down = nn.Conv2d(width, 2 * width, 3, stride=2, padding=1)
        self.middle = Residual(2 * width, emb)
        self.up = nn.ConvTranspose2d(2 * width, width, 4, stride=2, padding=1)
        self.merge = nn.Conv2d(2 * width, width, 3, padding=1)
        self.decoder = Residual(width, emb)
        self.output = nn.Conv2d(width, 1, 3, padding=1)

    def forward(self, x, t):
        frequencies = torch.exp(torch.linspace(0, -math.log(10000), 8, device=x.device, dtype=x.dtype))
        phase = t.to(x.dtype)[:, None] * frequencies[None]
        embedding = self.embedding(torch.cat((phase.sin(), phase.cos()), dim=1))
        skip = self.encoder(self.input(x), embedding)
        h = self.middle(self.down(skip), embedding)
        h = self.merge(torch.cat((self.up(h), skip), dim=1))
        return self.output(self.decoder(h, embedding))


def simple_loss(model, x0, t, noise, diffusion):
    return (model(q_sample(x0, t, noise, diffusion), t) - noise).square().mean()


def reverse_mean(model, xt, t, diffusion):
    beta = extract(diffusion['beta'], t, xt)
    alpha = extract(diffusion['alpha'], t, xt)
    abar = extract(diffusion['bar'], t, xt)
    return (xt - beta / (1 - abar).sqrt() * model(xt, t)) / alpha.sqrt()


def p_sample(model, xt, t, noise, diffusion):
    """σt²=βt; el último paso devuelve la media sin añadir ruido."""
    mean = reverse_mean(model, xt, t, diffusion)
    variance = extract(diffusion['beta'], t, xt)
    mask = (t > 1).to(xt.dtype).reshape(-1, *([1] * (xt.ndim - 1)))
    return mean + mask * variance.sqrt() * noise


def logdiffexp(larger, smaller):
    return larger + torch.log(-torch.expm1(smaller - larger))


def discrete_decoder_nll(x0, mean, sigma):
    """Negativo del log de masa gaussiana sobre 256 bins, en float64.

    Centros en [-1,1]; el primer y último bin se extienden hasta ±infinito.
    Se calcula en la cola más estable para no restar CDF próximas a uno.
    """
    x, mu, std = x0.double(), mean.double(), sigma.double()
    upper = (x + 1 / 255 - mu) / std
    lower = (x - 1 / 255 - mu) / std
    left = logdiffexp(torch.special.log_ndtr(upper), torch.special.log_ndtr(lower))
    right = logdiffexp(torch.special.log_ndtr(-lower), torch.special.log_ndtr(-upper))
    middle = torch.where(lower > 0, right, left)
    logprob = torch.where(x <= -1 + 1e-7, torch.special.log_ndtr(upper), middle)
    logprob = torch.where(x >= 1 - 1e-7, torch.special.log_ndtr(-lower), logprob)
    return -logprob.flatten(1).sum(1)


def estimate_bpd(model, batch, diffusion, repeats, generator):
    """Media MC de L_T + L_0 + (T−1)L_{t−1} por imagen; tiempo uniforme."""
    T = len(diffusion['beta']) - 1
    x0 = batch
    ab_T = diffusion['bar'][T].item()
    prior = .5 * (ab_T * x0.double().square() + (1 - ab_T) - 1 - math.log1p(-ab_T))
    prior = prior.flatten(1).sum(1)
    estimates = []
    with torch.no_grad():
        for _ in range(repeats):
            t = torch.randint(2, T + 1, (len(x0),), device=x0.device, generator=generator)
            noise = torch.randn(x0.shape, device=x0.device, dtype=x0.dtype, generator=generator)
            xt = q_sample(x0, t, noise, diffusion)
            true_mean, true_var = posterior(x0, xt, t, diffusion)
            model_mean = reverse_mean(model, xt, t, diffusion)
            model_var = extract(diffusion['beta'], t, xt)
            kl = .5 * (torch.log(model_var.double() / true_var.double()) +
                       (true_var.double() + (true_mean.double() - model_mean.double()).square()) /
                       model_var.double() - 1)
            kl = kl.flatten(1).sum(1)
            t1 = torch.ones(len(x0), device=x0.device, dtype=torch.long)
            eps1 = torch.randn(x0.shape, device=x0.device, dtype=x0.dtype, generator=generator)
            x1 = q_sample(x0, t1, eps1, diffusion)
            mu1 = reverse_mean(model, x1, t1, diffusion)
            decoder = discrete_decoder_nll(x0, mu1, diffusion['beta'][1].sqrt())
            estimates.append(((prior + (T - 1) * kl + decoder) / (x0[0].numel() * math.log(2))).cpu().numpy())
    return np.stack(estimates)


def feature_array(x):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim != 2 or len(x) < 2 or x.shape[1] == 0 or not np.isfinite(x).all():
        raise ValueError('Se necesitan al menos dos vectores finitos por conjunto')
    return x


def frechet_features(real, generated):
    """Fréchet de m19-l11 en características propias: no es FID Inception."""
    real, generated = feature_array(real), feature_array(generated)
    if real.shape[1] != generated.shape[1]:
        raise ValueError('Las características deben tener la misma dimensión')
    a = np.atleast_2d(np.cov(real, rowvar=False))
    b = np.atleast_2d(np.cov(generated, rowvar=False))
    values, vectors = np.linalg.eigh((a + a.T) / 2)
    values_b = np.linalg.eigvalsh((b + b.T) / 2)
    if values.min() < -1e-9 * max(1., np.abs(values).max()) or values_b.min() < -1e-9 * max(1., np.abs(values_b).max()):
        raise ValueError('La covarianza no es semidefinida positiva')
    root = (vectors * np.sqrt(np.maximum(values, 0))) @ vectors.T
    middle = root @ b @ root
    eigenvalues = np.linalg.eigvalsh((middle + middle.T) / 2)
    if eigenvalues.min() < -1e-9 * max(1., np.abs(eigenvalues).max()):
        raise ValueError('El producto de covarianzas no es semidefinido positivo')
    mean_distance = np.square(real.mean(0) - generated.mean(0)).sum()
    result = float(mean_distance + np.trace(a) + np.trace(b) - 2 * np.sqrt(np.maximum(eigenvalues, 0)).sum())
    scale = max(1., mean_distance + abs(np.trace(a)) + abs(np.trace(b)))
    if result < -1e-8 * scale:
        raise ValueError('La distancia es negativa más allá de la tolerancia')
    return max(0., result)


def polynomial_mmd2(real, generated):
    """Estimador insesgado de MMD² polinómica, con el núcleo de KID."""
    real, generated = feature_array(real), feature_array(generated)
    if real.shape[1] != generated.shape[1]:
        raise ValueError('Las características deben tener la misma dimensión')
    dim = real.shape[1]
    a = (real @ real.T / dim + 1) ** 3
    b = (generated @ generated.T / dim + 1) ** 3
    cross = (real @ generated.T / dim + 1) ** 3
    m, n = len(real), len(generated)
    return float((a.sum() - np.trace(a)) / (m * (m - 1)) +
                 (b.sum() - np.trace(b)) / (n * (n - 1)) - 2 * cross.mean())


def precision_recall(real, generated, k=3):
    real, generated = feature_array(real), feature_array(generated)
    if real.shape[1] != generated.shape[1] or k < 1 or k >= min(len(real), len(generated)):
        raise ValueError('Dimensiones o número de vecinos incompatibles')
    def radii(x):
        distance = cdist(x, x, metric='sqeuclidean')
        np.fill_diagonal(distance, np.inf)
        return np.partition(distance, k - 1, axis=1)[:, k - 1]
    r_real, r_generated = radii(real), radii(generated)
    distances = cdist(real, generated, metric='sqeuclidean')
    return (float(np.any(distances <= r_real[:, None], axis=0).mean()),
            float(np.any(distances <= r_generated[None, :], axis=1).mean()))


def evaluate(real, generated, k=3, repeats=100, seed=13):
    real, generated = feature_array(real), feature_array(generated)
    if repeats < 1:
        raise ValueError('repeats debe ser positivo')
    def metrics(x, y):
        precision, recall = precision_recall(x, y, k)
        return np.array([frechet_features(x, y), polynomial_mmd2(x, y), precision, recall])
    observed = metrics(real, generated)
    rng = np.random.default_rng(seed)
    bootstrap = np.stack([metrics(real[rng.integers(len(real), size=len(real))],
                                  generated[rng.integers(len(generated), size=len(generated))])
                          for _ in range(repeats)])
    lower, upper = np.percentile(bootstrap, [2.5, 97.5], axis=0)
    return {name: {'value': float(value), 'bootstrap_95': [float(low), float(high)]}
            for name, value, low, high in zip(('frechet', 'mmd2_poly', 'precision', 'recall'),
                                               observed, lower, upper)}


class FashionFeatures(nn.Module):
    """Arquitectura del arnés Fashion de m19-l11, aplicada aquí a 28×28."""
    def __init__(self):
        super().__init__()
        self.conv = nn.Sequential(nn.Conv2d(1, 16, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
                                  nn.Conv2d(16, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
                                  nn.AdaptiveAvgPool2d((4, 4)), nn.Flatten())
        self.embedding = nn.Sequential(nn.Linear(32 * 4 * 4, 64), nn.ReLU())
        self.classifier = nn.Linear(64, 10)

    def features(self, image):
        return self.embedding(self.conv(image))

    def forward(self, image):
        return self.classifier(self.features(image))


def checks(device):
    d = schedule(20, device)
    assert d['bar'][0].item() == 1 and d['posterior_variance'][1].item() == 0
    assert torch.all(d['beta'][1:] > 0) and torch.all(d['beta'][1:] < 1)
    assert torch.all(d['bar'][1:] < d['bar'][:-1])
    gen = torch.Generator(device=device).manual_seed(1701)
    x0 = torch.tensor([[.7]], device=device).expand(20000, 1)
    t = torch.full((len(x0),), 10, dtype=torch.long, device=device)
    z1 = torch.randn(x0.shape, device=device, generator=gen)
    z2 = torch.randn(x0.shape, device=device, generator=gen)
    xp = q_sample(x0, t - 1, z1, d)
    xt = extract(d['alpha'], t, xp).sqrt() * xp + extract(d['beta'], t, xp).sqrt() * z2
    mu, var = posterior(x0, xt, t, d)
    residual = ((xp - mu) / var.sqrt()).flatten()
    correlation = torch.mean((residual - residual.mean()) * (xt.flatten() - xt.mean())) / xt.std()
    assert abs(residual.mean().item()) < .04 and abs(residual.var(unbiased=True).item() - 1) < .05
    assert abs(correlation.item()) < .04
    one = torch.ones(2, dtype=torch.long, device=device)
    zero = torch.zeros((2, 1, 4, 4), device=device)
    class Zero(nn.Module):
        def forward(self, x, t):
            return torch.zeros_like(x)
    mu = reverse_mean(Zero(), zero, one, d)
    assert torch.equal(p_sample(Zero(), zero, one, torch.ones_like(zero), d), mu)
    assert torch.equal(p_sample(Zero(), zero, one, -torch.ones_like(zero), d), mu)
    # Las 256 masas de un decodificador gaussiano suman 1, incluso en los bordes.
    bins = torch.linspace(-1, 1, 256, device=device, dtype=torch.float64).reshape(256, 1)
    nll = discrete_decoder_nll(bins, torch.full_like(bins, .93), torch.tensor(.2, device=device))
    assert abs(torch.exp(-nll).sum().item() - 1) < 1e-12
    assert torch.isfinite(discrete_decoder_nll(bins, torch.full_like(bins, 3.),
                                                torch.tensor(.02, device=device))).all()
    # Contraste independiente de L_T + (T−1) KL + L_0, usando el mismo azar.
    small = schedule(5, device)
    x_test = torch.zeros((3, 1, 1, 1), device=device, dtype=torch.float64)
    first = torch.Generator(device=device).manual_seed(1703)
    second = torch.Generator(device=device).manual_seed(1703)
    actual_bpd = estimate_bpd(Zero(), x_test, small, 1, first)[0]
    tt = torch.randint(2, 6, (3,), device=device, generator=second)
    e = torch.randn(x_test.shape, device=device, dtype=x_test.dtype, generator=second)
    bar = extract(small['bar'], tt, x_test)
    prev = extract(small['previous'], tt, x_test)
    beta = extract(small['beta'], tt, x_test)
    alpha = 1 - beta
    xtest = bar.sqrt() * x_test + (1 - bar).sqrt() * e
    qmean = beta * prev.sqrt() / (1 - bar) * x_test + alpha.sqrt() * (1 - prev) / (1 - bar) * xtest
    qvar = beta * (1 - prev) / (1 - bar)
    pmean = xtest / alpha.sqrt()
    kl = .5 * (torch.log(beta / qvar) + (qvar + (qmean - pmean).square()) / beta - 1)
    noise1 = torch.randn(x_test.shape, device=device, dtype=x_test.dtype, generator=second)
    x1 = math.sqrt(1e-4) * noise1
    mean1 = x1 / math.sqrt(1 - 1e-4)
    normal = torch.distributions.Normal(torch.tensor(0., device=device, dtype=torch.float64),
                                        torch.tensor(1., device=device, dtype=torch.float64))
    lower = (-1 / 255 - mean1.double()) / .01
    upper = (1 / 255 - mean1.double()) / .01
    decoder = -(normal.cdf(upper) - normal.cdf(lower)).log().flatten()
    last = small['bar'][-1].item()
    prior = .5 * ((1-last) - 1 - math.log1p(-last))
    expected_bpd = (prior + 4 * kl.flatten().double() + decoder) / math.log(2)
    assert np.allclose(actual_bpd, expected_bpd.cpu().numpy(), rtol=1e-5, atol=1e-5), (actual_bpd, expected_bpd)
    tvec = torch.tensor([0, 1], device=device, dtype=torch.long)
    z = torch.randn((2, 1, 4, 4), device=device, generator=gen)
    assert torch.equal(q_sample(z, tvec, torch.zeros_like(z), d)[0], z[0])
    # Contraste de Fréchet contra identidad de rango bajo en dimensión pequeña.
    random = np.random.default_rng(1702)
    a, b = random.normal(size=(12, 4)), random.normal(size=(11, 4))
    x, y = a - a.mean(0), b - b.mean(0)
    cross = np.linalg.svd(x @ y.T, compute_uv=False).sum() / math.sqrt((len(a)-1)*(len(b)-1))
    exact = ((a.mean(0)-b.mean(0))**2).sum() + (x*x).sum()/(len(a)-1) + (y*y).sum()/(len(b)-1) - 2*cross
    assert abs(exact - frechet_features(a, b)) < 1e-10
    def kernel(x, y):
        return (x @ y / len(x) + 1) ** 3
    explicit_mmd = (sum(kernel(x, y) for i, x in enumerate(a) for j, y in enumerate(a) if i != j) /
                    (len(a)*(len(a)-1)) +
                    sum(kernel(x, y) for i, x in enumerate(b) for j, y in enumerate(b) if i != j) /
                    (len(b)*(len(b)-1)) -
                    2 * sum(kernel(x, y) for x in a for y in b) / (len(a)*len(b)))
    assert abs(explicit_mmd - polynomial_mmd2(a, b)) < 1e-10
    assert precision_recall(a, a, k=3) == (1., 1.)
    assert all(np.isfinite(value['bootstrap_95']).all() for value in evaluate(a, b, repeats=5, seed=1704).values())
    print(f'Controles: posterior simulada media={residual.mean():.4f}, varianza={residual.var():.4f}, '
          'decoder discreto, t=0/1, Fréchet, MMD² y vecinos correctos.', flush=True)


def run_one(kind, root, output_root, quick, device):
    cls = datasets.MNIST if kind == 'mnist' else datasets.FashionMNIST
    transform = transforms.ToTensor()
    original_train = cls(root, train=True, download=True, transform=transform)
    original_test = cls(root, train=False, download=True, transform=transform)
    order = torch.randperm(len(original_train), generator=torch.Generator().manual_seed(1710)).tolist()
    train = Subset(original_train, order[:128] if quick else order)
    count, batch_size, epochs, width, T = (16, 8, 1, 8, 20) if quick else (1024, 128, 20, 32, 1000)
    test = Subset(original_test, range(count))
    train_loader = DataLoader(train, batch_size=batch_size, shuffle=True, num_workers=0,
                              generator=torch.Generator().manual_seed(1711))
    diffusion = schedule(T, device)
    torch.manual_seed(1712)
    model = TimeUNet(width).to(device)
    optimizer = torch.optim.Adam(model.parameters(), lr=.0002)
    generator = torch.Generator(device=device).manual_seed(1713)
    output = Path(output_root) / kind
    output.mkdir(parents=True, exist_ok=True)
    history = []
    for epoch in range(1, epochs + 1):
        model.train()
        total, n = 0., 0
        for images, _ in train_loader:
            x0 = images.to(device) * 2 - 1
            t = torch.randint(1, T + 1, (len(x0),), device=device, generator=generator)
            noise = torch.randn(x0.shape, device=device, generator=generator)
            loss = simple_loss(model, x0, t, noise, diffusion)
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 10, error_if_nonfinite=True)
            optimizer.step()
            total += loss.item() * len(x0)
            n += len(x0)
        history.append(total / n)
        print(f'{kind} época {epoch}: Lsimple media por componente {total/n:.6f}', flush=True)
    checkpoint = {'model': model.state_dict(), 'optimizer': optimizer.state_dict(), 'width': width,
                  'T': T, 'epochs': epochs, 'dataset': kind, 'quick': quick,
                  'betas': diffusion['beta'].cpu(), 'train_seed': 1712}
    torch.save(checkpoint, output / 'ddpm.pt')
    restored = torch.load(output / 'ddpm.pt', map_location=device, weights_only=True)
    inference = TimeUNet(width).to(device).eval()
    inference.load_state_dict(restored['model'])
    assert all(torch.equal(model.state_dict()[k], inference.state_dict()[k]) for k in model.state_dict())
    del model, optimizer, checkpoint, restored, loss, x0, noise
    if device.type == 'cuda':
        torch.cuda.empty_cache()
    # MC independiente por repetición sobre las mismas imágenes test: error de MC, no de población.
    evaluation_gen = torch.Generator(device=device).manual_seed(1714)
    eval_loader = DataLoader(test, batch_size=8 if quick else 64, shuffle=False, num_workers=0)
    repeats = 3 if quick else 10
    per_repeat = [[] for _ in range(repeats)]
    for images, _ in eval_loader:
        values = estimate_bpd(inference, images.to(device) * 2 - 1, diffusion, repeats, evaluation_gen)
        for i in range(repeats):
            per_repeat[i].extend(values[i].tolist())
    repeat_means = np.asarray([np.mean(values) for values in per_repeat])
    bpd = float(repeat_means.mean())
    se_mc = float(repeat_means.std(ddof=1) / math.sqrt(repeats))
    print(f'{kind}: −ELBO estimado {bpd:.5f} bits/dim; error estándar MC {se_mc:.5f} '
          f'({repeats} repeticiones, {count} test).', flush=True)
    # Algoritmo de Ho para imágenes: media sin ruido en t=1; no se recorta dentro de la cadena.
    sample_gen = torch.Generator(device=device).manual_seed(1715)
    generated = []
    with torch.no_grad():
        for start in range(0, count, 8 if quick else 64):
            size = min(8 if quick else 64, count - start)
            x = torch.randn((size, 1, 28, 28), device=device, generator=sample_gen)
            for step in range(T, 0, -1):
                t = torch.full((size,), step, device=device, dtype=torch.long)
                noise = (torch.randn(x.shape, device=device, generator=sample_gen)
                         if step > 1 else torch.zeros_like(x))
                x = p_sample(inference, x, t, noise, diffusion)
                if not torch.isfinite(x).all():
                    raise FloatingPointError('La cadena ancestral dejó de ser finita')
            generated.append(x.cpu())
    generated = torch.cat(generated)
    outside = float(((generated < -1) | (generated > 1)).float().mean())
    fake = ((generated + 1) / 2).clamp(0, 1)
    save_image(fake[:16], output / 'samples.png', nrow=4)
    del inference, generated
    if device.type == 'cuda':
        torch.cuda.empty_cache()
    # Arnés de m19-l11: misma arquitectura, adaptada a 28×28 y entrenada en el conjunto elegido.
    torch.manual_seed(1716)
    classifier = FashionFeatures().to(device)
    classifier_opt = torch.optim.Adam(classifier.parameters(), lr=.001)
    classifier_epochs = 1 if quick else 5
    for _ in range(classifier_epochs):
        classifier.train()
        for images, labels in train_loader:
            images, labels = images.to(device), labels.to(device)
            classifier_opt.zero_grad(set_to_none=True)
            F.cross_entropy(classifier(images), labels).backward()
            classifier_opt.step()
    classifier.eval()
    real_features, fake_features = [], []
    correct, position = 0, 0
    with torch.no_grad():
        for images, labels in eval_loader:
            n = len(images)
            features = classifier.features(images.to(device))
            correct += (classifier.classifier(features).argmax(1).cpu() == labels).sum().item()
            real_features.append(features.cpu().numpy())
            fake_features.append(classifier.features(fake[position:position+n].to(device)).cpu().numpy())
            position += n
    real_features, fake_features = np.concatenate(real_features), np.concatenate(fake_features)
    metric_repeats = 12 if quick else 100
    metrics = evaluate(real_features, fake_features, k=3, repeats=metric_repeats, seed=1717)
    accuracy = correct / count
    np.savez_compressed(output / 'features.npz', real=real_features, generated=fake_features)
    torch.save({'model': classifier.state_dict(), 'kind': kind, 'epochs': classifier_epochs,
                'resolution': 28}, output / 'feature-classifier.pt')
    report = {'dataset': kind, 'quick': quick, 'T': T, 'train_count': len(train), 'test_count': count,
              'epochs': epochs, 'training_losses': history, 'negative_elbo_bpd_mc_mean': bpd,
              'monte_carlo_standard_error': se_mc, 'mc_repeats': repeats,
              'metrics_custom_features': metrics, 'metric_bootstrap_repeats': metric_repeats,
              'metric_bootstrap_seed': 1717, 'neighbors_k': 3, 'classifier_test_accuracy': accuracy,
              'classifier_epochs': classifier_epochs, 'out_of_range_before_display_clip': outside,
              'variance': 'beta_t', 'decoder': 'gaussiana discretizada; bins extremos semiinfinitos',
              'display_sampler': 'media sin ruido en t=1', 'feature_extractor': 'm19-l11 FashionFeatures adaptado a 28×28; no Inception',
              'training_seed': 1712, 'elbo_seed': 1714, 'sampling_seed': 1715}
    (output / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    for name, value in metrics.items():
        print(f"{kind} {name}: {value['value']:.6f}; bootstrap 95 % {value['bootstrap_95']}", flush=True)
    print(f'{kind}: clasificador test {accuracy:.3f}; fuera de [−1,1] {outside:.3f}. '
          'Son características propias, no FID ni KID Inception.', flush=True)
    print('El promedio MC estima una cota superior del NLL, no garantiza una cota en cada realización.', flush=True)
    del classifier, classifier_opt, train, test, train_loader, fake
    if device.type == 'cuda':
        torch.cuda.empty_cache()


def main():
    quick = os.environ.get('ORYON_QUICK') == '1'
    selection = os.environ.get('ORYON_DATASET', 'both').lower()
    if selection not in ('mnist', 'fashion', 'both'):
        raise ValueError('ORYON_DATASET debe ser mnist, fashion o both')
    root = os.environ.get('ORYON_DATA_ROOT', './data')
    output = os.environ.get('ORYON_OUTPUT_DIR', './ddpm-results')
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'dispositivo {device}; quick {quick}', flush=True)
    checks(device)
    for kind in ('mnist', 'fashion') if selection == 'both' else (selection,):
        run_one(kind, root, output, quick, device)


if __name__ == '__main__':
    main()
