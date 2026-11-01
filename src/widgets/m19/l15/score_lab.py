"""Score matching y Tweedie. ORYON_QUICK=1 comprueba el recorrido completo.

ORYON_DATA_ROOT define la caché de torchvision y ORYON_OUTPUT_DIR la salida.
El entrenamiento normal es deliberadamente mayor que la comprobación rápida.
"""
import csv
import math
import os
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader, Subset
from torchvision import datasets, transforms
from torchvision.utils import save_image

torch.set_num_threads(2)
SIGMA_2D = 0.4
SIGMA_IMAGE = 0.35


class ScoreMLP(nn.Module):
    def __init__(self, width=128):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(2, width), nn.SiLU(), nn.Linear(width, width),
                                 nn.SiLU(), nn.Linear(width, 2))

    def forward(self, x):
        return self.net(x)


class Denoiser(nn.Module):
    def __init__(self, width=32):
        super().__init__()
        self.net = nn.Sequential(nn.Conv2d(1, width, 3, padding=1), nn.SiLU(),
                                 nn.Conv2d(width, width, 3, padding=1), nn.SiLU(),
                                 nn.Conv2d(width, width, 3, padding=1), nn.SiLU(),
                                 nn.Conv2d(width, 1, 3, padding=1))

    def forward(self, noisy):
        # Sin recorte: la media condicional se estima por MSE, también fuera de [0, 1].
        return noisy + self.net(noisy)


def sliced_loss(net, data, n_projections=1):
    if n_projections < 1:
        raise ValueError('Se necesita al menos una proyección')
    x = data.detach().requires_grad_(True)
    score = net(x)
    terms = []
    for _ in range(n_projections):
        # E[v vᵀ] = I. La traza se estima con una VJP por proyección.
        v = torch.empty_like(x).bernoulli_(0.5).mul_(2).sub_(1)
        jtv = torch.autograd.grad((score * v).sum(), x, create_graph=True, retain_graph=True)[0]
        terms.append((jtv * v).sum(dim=1))
    return (0.5 * score.square().sum(dim=1) + torch.stack(terms).mean(dim=0)).mean()


def dsm_loss(net, data, sigma):
    if sigma <= 0:
        raise ValueError('sigma debe ser positiva')
    epsilon = torch.randn_like(data)
    score = net(data + sigma * epsilon)
    # Equivale a σ² ||s + ε/σ||²: escala bien al cambiar σ.
    return (sigma * score + epsilon).square().sum(dim=1).mean()


def means(device, dtype=torch.float32):
    angle = torch.arange(8, device=device, dtype=dtype) * (2 * math.pi / 8)
    return 2 * torch.stack((torch.cos(angle), torch.sin(angle)), dim=1)


def sample_mixture(n, device, generator):
    components = torch.randint(8, (n,), device=device, generator=generator)
    return means(device)[components] + 0.4 * torch.randn((n, 2), device=device, generator=generator)


def exact_score(x, sigma=0):
    variance = 0.4 ** 2 + sigma ** 2
    delta = means(x.device, x.dtype)[None, :, :] - x[:, None, :]
    probs = torch.softmax(-delta.square().sum(dim=-1) / (2 * variance), dim=1)
    return (probs[..., None] * delta).sum(dim=1) / variance


def langevin(net, initial, n_steps, h, generator):
    if n_steps < 0 or h <= 0:
        raise ValueError('Pasos o tamaño de paso inválidos')
    x = initial.clone()
    with torch.no_grad():
        for _ in range(n_steps):
            x = x + 0.5 * h * net(x) + math.sqrt(h) * torch.randn(
                x.shape, dtype=x.dtype, device=x.device, generator=generator)
            if not torch.isfinite(x).all():
                raise FloatingPointError('Langevin produjo valores no finitos')
    return x


def empirical_logits(query, prototypes, sigma):
    q = np.asarray(query, dtype=np.float64).reshape(-1)
    x = np.asarray(prototypes, dtype=np.float64).reshape(len(prototypes), -1)
    # La expansión evita crear una matriz adicional de diferencias de tamaño N × 784.
    squared = np.einsum('ij,ij->i', x, x) - 2 * (x @ q) + q @ q
    return -squared / (2 * sigma ** 2)


def empirical_posterior_numpy(query, prototypes, sigma):
    """Mezcla empírica con masas iguales: pesos de Bayes, sin usar la red."""
    q = np.asarray(query, dtype=np.float64).reshape(-1)
    x = np.asarray(prototypes, dtype=np.float64).reshape(len(prototypes), -1)
    logits = empirical_logits(q, x, sigma)
    peak = logits.max()
    weights = np.exp(logits - peak)
    weights /= weights.sum()
    return weights @ x, float(peak + np.log(np.exp(logits - peak).sum()) - np.log(len(x)))


def check_tweedie_numpy(query, prototypes, sigma, coordinates, step=1e-4):
    """Diferencias finitas del log de la mezcla, no de la identidad de Tweedie."""
    q = np.asarray(query, dtype=np.float64).reshape(-1).copy()
    posterior, _ = empirical_posterior_numpy(q, prototypes, sigma)
    x = np.asarray(prototypes, dtype=np.float64).reshape(len(prototypes), -1)
    logits = empirical_logits(q, x, sigma)
    def logsum(values):
        peak = values.max()
        return peak + np.log(np.exp(values - peak).sum()) - np.log(len(values))
    errors = []
    for j in coordinates:
        # Se recalcula la log-densidad en q ± h e_j mediante su expansión cuadrática exacta.
        perturb = step * (x[:, j] - q[j]) / sigma ** 2
        common = step ** 2 / (2 * sigma ** 2)
        lp = logsum(logits + perturb - common)
        lm = logsum(logits - perturb - common)
        grad_fd = (lp - lm) / (2 * step)
        errors.append(abs(posterior[j] - (q[j] + sigma ** 2 * grad_fd)))
    return max(errors)


def checks(device):
    torch.manual_seed(1501)
    class Linear(nn.Module):
        def forward(self, x):
            return -x
    x = torch.tensor([[1., 2.], [-1., .5]], device=device)
    # En -I, la traza es -2 para cualquier vector Rademacher.
    actual = sliced_loss(Linear(), x, 2).item()
    expected = (0.5 * x.square().sum(1) - 2).mean().item()
    assert abs(actual - expected) < 1e-6
    pts = torch.tensor([[0.3, -0.7]], device=device, dtype=torch.float64, requires_grad=True)
    delta = pts[:, None, :] - means(device, torch.float64)[None]
    logp = torch.logsumexp(-delta.square().sum(-1) / (2 * .16), dim=1)
    automatic = torch.autograd.grad(logp.sum(), pts)[0]
    assert torch.allclose(automatic, exact_score(pts), atol=1e-10, rtol=1e-10)
    prototypes = np.array([[0., 1., -1.], [1., 0., 1.], [-1., .5, 0.]])
    err = check_tweedie_numpy(np.array([.2, -.1, .4]), prototypes, .7, [0, 1, 2])
    assert err < 1e-7
    print(f'Controles: traza exacta, score de mezcla y Tweedie por diferencias finitas; error máximo {err:.3g}', flush=True)


def train_2d(device, quick, output):
    steps, width, batch = (24, 32, 64) if quick else (5000, 128, 512)
    models = {}
    for method in ('sliced', 'dsm'):
        torch.manual_seed(1510)
        gen = torch.Generator(device=device).manual_seed(1511)
        net = ScoreMLP(width).to(device)
        opt = torch.optim.Adam(net.parameters(), lr=0.001)
        for step in range(steps):
            data = sample_mixture(batch, device, gen)
            loss = sliced_loss(net, data) if method == 'sliced' else dsm_loss(net, data, SIGMA_2D)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 10, error_if_nonfinite=True)
            opt.step()
        print(f'2D {method}: pasos {steps}, última pérdida {loss.item():.6f}', flush=True)
        models[method] = net.eval()
        torch.save({'method': method, 'model': net.state_dict(), 'width': width,
                    'steps': steps, 'sigma': SIGMA_2D if method == 'dsm' else 0}, output / f'{method}.pt')
    eval_gen = torch.Generator(device=device).manual_seed(1512)
    near = sample_mixture(2048, device, eval_gen)
    far = (torch.rand((2048, 2), device=device, generator=eval_gen) * 2 - 1) * 5
    # El score DSM se compara con la densidad suavizada, no con la original.
    with torch.no_grad():
        for method, net in models.items():
            sigma = SIGMA_2D if method == 'dsm' else 0
            data_eval = near + sigma * torch.randn(near.shape, device=device, generator=eval_gen)
            in_error = (net(data_eval) - exact_score(data_eval, sigma)).square().sum(1).mean().item()
            # Región alejada de TODOS los centros: comparación condicional, no promedio global.
            away = far[torch.cdist(far, means(device)).min(dim=1).values > 2]
            far_error = (net(away) - exact_score(away, sigma)).square().sum(1).mean().item()
            starts = torch.randn((512, 2), device=device, generator=eval_gen) * 3
            samples = langevin(net, starts, 100 if quick else 1500, .01, eval_gen)
            np.save(output / f'{method}-samples.npy', samples.cpu().numpy())
            assigned = torch.cdist(samples, means(device)).min(dim=1)
            coverage = torch.bincount(assigned.indices[assigned.values < .8], minlength=8)
            print(f'{method}: MSE score en datos {in_error:.4f}, lejos {far_error:.4f}; '
                  f'cuentas cerca de cada centro {coverage.tolist()}', flush=True)
    print('MSE del score se mide por suma de componentes. La cobertura no prueba convergencia; ULA tiene sesgo de paso.', flush=True)


def train_images(device, quick, output, root):
    raw_train = datasets.MNIST(root, train=True, download=True, transform=transforms.ToTensor())
    raw_test = datasets.MNIST(root, train=False, download=True, transform=transforms.ToTensor())
    ntrain, ntest, width, epochs = (128, 32, 8, 1) if quick else (60000, 10000, 32, 5)
    indices = torch.randperm(len(raw_train), generator=torch.Generator().manual_seed(1520))[:ntrain].tolist()
    train = Subset(raw_train, indices)
    test = Subset(raw_test, range(ntest))
    train_loader = DataLoader(train, batch_size=32 if quick else 128, shuffle=True, num_workers=0,
                              generator=torch.Generator().manual_seed(1521))
    test_loader = DataLoader(test, batch_size=32 if quick else 128, shuffle=False, num_workers=0)
    torch.manual_seed(1522)
    gen = torch.Generator(device=device).manual_seed(1523)
    model = Denoiser(width).to(device)
    opt = torch.optim.Adam(model.parameters(), lr=0.001)
    history = []
    for epoch in range(1, epochs + 1):
        model.train()
        total, count = 0., 0
        for clean, _ in train_loader:
            clean = clean.to(device)
            noisy = clean + SIGMA_IMAGE * torch.randn(clean.shape, device=device, generator=gen)
            loss = (model(noisy) - clean).square().mean()
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            total += loss.item() * len(clean)
            count += len(clean)
        history.append((epoch, total / count))
        print(f'MNIST época {epoch}: MSE de entrenamiento {total / count:.6f}', flush=True)
    with (output / 'denoiser-history.csv').open('w', encoding='utf-8', newline='') as file:
        writer = csv.writer(file)
        writer.writerow(('epoch', 'mse_train'))
        writer.writerows(history)
    torch.save({'model': model.state_dict(), 'width': width, 'sigma': SIGMA_IMAGE,
                'epochs': epochs, 'quick': quick}, output / 'denoiser.pt')
    model.eval()
    evaluation_gen = torch.Generator(device=device).manual_seed(1524)
    network_total, noisy_total, count = 0., 0., 0
    first = None
    with torch.no_grad():
        for clean, _ in test_loader:
            clean = clean.to(device)
            noisy = clean + SIGMA_IMAGE * torch.randn(clean.shape, device=device, generator=evaluation_gen)
            denoised = model(noisy)
            network_total += (denoised - clean).square().sum().item()
            noisy_total += (noisy - clean).square().sum().item()
            count += clean.numel()
            if first is None:
                first = (clean[:4].cpu(), noisy[:4].cpu(), denoised[:4].cpu())
    print(f'MNIST test: MSE ruidoso {noisy_total/count:.6f}, denoiser {network_total/count:.6f}', flush=True)
    save_image(torch.cat(first).clamp(0, 1), output / 'mnist-clean-noisy-denoised.png', nrow=4)
    # El prior empírico contiene exactamente las imágenes de entrenamiento de la red.
    # Las consultas son test, y el prior no pretende ser la distribución real de MNIST.
    prototype_count = len(train)
    # Igual conversión float32 que ToTensor; se eleva después a float64 para Bayes.
    prototypes = (raw_train.data[indices].reshape(prototype_count, -1)
                  .to(dtype=torch.float32).div_(255).numpy().astype(np.float64))
    clean, noisy, prediction = first
    coords = [0, 100, 250, 400, 600, 783]
    errs, posterior_mse, network_mse, approximation_mse = [], [], [], []
    for i in range(len(noisy)):
        q = noisy[i].numpy().reshape(-1)
        posterior, _ = empirical_posterior_numpy(q, prototypes, SIGMA_IMAGE)
        errs.append(check_tweedie_numpy(q, prototypes, SIGMA_IMAGE, coords))
        posterior_mse.append(np.mean((posterior - clean[i].numpy().reshape(-1)) ** 2))
        network_mse.append(np.mean((prediction[i].numpy().reshape(-1) - clean[i].numpy().reshape(-1)) ** 2))
        approximation_mse.append(np.mean((prediction[i].numpy().reshape(-1) - posterior) ** 2))
    assert max(errs) < 1e-6
    print(f'Tweedie, prior empírico de {prototype_count} imágenes de train y {len(noisy)} consultas test: '
          f'error máximo diferencias finitas {max(errs):.3g}; MSE posterior {np.mean(posterior_mse):.6f}, '
          f'red {np.mean(network_mse):.6f}; MSE red respecto a posterior {np.mean(approximation_mse):.6f}', flush=True)
    print('El posterior usa el prior finito indicado. La red es una aproximación entrenada: no se supone que coincida con ese posterior.', flush=True)


def main():
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    quick = os.environ.get('ORYON_QUICK') == '1'
    output = Path(os.environ.get('ORYON_OUTPUT_DIR', './score-results'))
    output.mkdir(parents=True, exist_ok=True)
    root = os.environ.get('ORYON_DATA_ROOT', './data')
    print(f'dispositivo {device}; verificación corta {quick}', flush=True)
    checks(device)
    train_2d(device, quick, output)
    train_images(device, quick, output, root)
    if device.type == 'cuda':
        torch.cuda.empty_cache()


if __name__ == '__main__':
    main()
