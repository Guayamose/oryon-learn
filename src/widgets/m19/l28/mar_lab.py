"""Mini-MAR y prior VQ causal en Fashion-MNIST, con evaluación compartida."""
import json
import math
import os
import platform
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Subset, TensorDataset
from torchvision import datasets, transforms, utils


QUICK = os.environ.get('ORYON_QUICK') == '1'
SEED = 19
K, D, N = 128, 32, 49
BS = 32 if QUICK else 128
EPOCHS_VQ = int(os.environ.get('ORYON_VQ_EPOCHS', 1 if QUICK else 12))
EPOCHS_PRIOR = int(os.environ.get('ORYON_PRIOR_EPOCHS', 1 if QUICK else 12))
IMAGE_COUNT = int(os.environ.get('ORYON_SAMPLE_IMAGES', 8 if QUICK else 128))
GROUPS = int(os.environ.get('ORYON_MAR_GROUPS', 4 if QUICK else 12))
DIFF_STEPS = int(os.environ.get('ORYON_MAR_DIFF_STEPS', 5 if QUICK else 20))
T = 1000
ROOT = Path(os.environ.get('ORYON_FASHION_ROOT', os.environ.get('ORYON_DATA_ROOT', './data')))
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './mar-lab-output'))
OUT.mkdir(parents=True, exist_ok=True)
torch.manual_seed(SEED)
np.random.seed(SEED)
torch.set_num_threads(1)
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
assert 1 <= GROUPS <= N and 1 <= DIFF_STEPS <= T and IMAGE_COUNT >= 2

train_all = datasets.FashionMNIST(ROOT, train=True, download=True, transform=transforms.ToTensor())
test_all = datasets.FashionMNIST(ROOT, train=False, download=True, transform=transforms.ToTensor())
train = Subset(train_all, range(256)) if QUICK else train_all
test = Subset(test_all, range(64)) if QUICK else test_all
assert IMAGE_COUNT <= len(test)
train_loader = DataLoader(train, batch_size=BS, shuffle=True, num_workers=0)
train_ordered = DataLoader(train, batch_size=BS, shuffle=False, num_workers=0)
test_loader = DataLoader(test, batch_size=BS, shuffle=False, num_workers=0)


class VQVAE(nn.Module):
    def __init__(self):
        super().__init__()
        width = 32 if QUICK else 64
        self.encoder = nn.Sequential(nn.Conv2d(1, width, 4, stride=2, padding=1), nn.ReLU(),
                                     nn.Conv2d(width, width, 4, stride=2, padding=1), nn.ReLU(),
                                     nn.Conv2d(width, D, 3, padding=1))
        self.codebook = nn.Embedding(K, D)
        nn.init.uniform_(self.codebook.weight, -1 / K, 1 / K)
        self.decoder = nn.Sequential(nn.Conv2d(D, width, 3, padding=1), nn.ReLU(),
                                     nn.ConvTranspose2d(width, width, 4, stride=2, padding=1), nn.ReLU(),
                                     nn.ConvTranspose2d(width, 1, 4, stride=2, padding=1), nn.Sigmoid())

    def encode(self, x):
        z = self.encoder(x).permute(0, 2, 3, 1).contiguous()
        flat, e = z.reshape(-1, D), self.codebook.weight
        dist = flat.square().sum(1, keepdim=True) + e.square().sum(1) - 2 * flat @ e.T
        indices = dist.argmin(1).reshape(-1, 7, 7)
        return z, self.codebook(indices), indices

    def forward(self, x):
        z, q, indices = self.encode(x)
        straight = z + (q - z).detach()
        rec = self.decode(straight.reshape(-1, N, D))
        return rec, F.mse_loss(q, z.detach()), F.mse_loss(z, q.detach()), indices

    def decode(self, latents):
        return self.decoder(latents.reshape(-1, 7, 7, D).permute(0, 3, 1, 2))


class CausalPrior(nn.Module):
    def __init__(self):
        super().__init__()
        width = 64 if QUICK else 128
        layer = nn.TransformerEncoderLayer(width, 4, 4 * width, dropout=0.1,
                                           batch_first=True, norm_first=True)
        self.tokens, self.positions = nn.Embedding(K + 1, width), nn.Embedding(N, width)
        self.network = nn.TransformerEncoder(layer, 1 if QUICK else 4, enable_nested_tensor=False)
        self.head = nn.Linear(width, K)

    def forward(self, prefix):
        n = prefix.size(1)
        x = self.tokens(prefix) + self.positions(torch.arange(n, device=prefix.device))[None]
        mask = torch.triu(torch.ones(n, n, dtype=torch.bool, device=prefix.device), diagonal=1)
        return self.head(self.network(x, mask=mask))


def shifted(codes):
    return torch.cat([torch.full_like(codes[:, :1], K), codes[:, :-1]], 1)


class MAR(nn.Module):
    def __init__(self):
        super().__init__()
        width = 64 if QUICK else 128
        layer = nn.TransformerEncoderLayer(width, 4, 4 * width, dropout=0.1,
                                           batch_first=True, norm_first=True)
        self.projection = nn.Linear(D, width)
        self.mask_token = nn.Parameter(torch.zeros(width))
        self.positions = nn.Embedding(N, width)
        self.network = nn.TransformerEncoder(layer, 1 if QUICK else 4, enable_nested_tensor=False)
        self.time = nn.Embedding(T, width)
        self.head = nn.Sequential(nn.Linear(D + 2 * width, width), nn.SiLU(),
                                  nn.Linear(width, width), nn.SiLU(), nn.Linear(width, D))

    def context(self, z, hidden):
        projected = self.projection(z)
        x = torch.where(hidden[..., None], self.mask_token, projected)
        x = x + self.positions(torch.arange(N, device=z.device))[None]
        return self.network(x)

    def eps(self, zt, t, context):
        return self.head(torch.cat((zt, self.time(t), context), dim=-1))


def extract(model, loader):
    zs, qs, indices, images = [], [], [], []
    model.eval()
    with torch.no_grad():
        for x, _ in loader:
            z, q, ids = model.encode(x.to(DEVICE))
            zs.append(z.reshape(-1, N, D).cpu())
            qs.append(q.reshape(-1, N, D).cpu())
            indices.append(ids.reshape(-1, N).cpu())
            images.append(x)
    return torch.cat(zs), torch.cat(qs), torch.cat(indices), torch.cat(images)


def stats(model, tensors, images):
    squared, count = 0., 0
    with torch.no_grad():
        for start in range(0, len(tensors), BS):
            rec = model.decode(tensors[start:start + BS].to(DEVICE)).cpu()
            delta = rec - images[start:start + BS]
            squared += delta.square().sum().item()
            count += delta.numel()
    return squared / count


def features(x):
    return F.avg_pool2d(x, 4).flatten(1).double().numpy()


def frechet(x, y):
    # Traza de la raíz PSD mediante producto simétrico, incluso si la covarianza es singular.
    m, n = x.mean(0), y.mean(0)
    a, b = np.cov(x, rowvar=False), np.cov(y, rowvar=False)
    e, u = np.linalg.eigh((a + a.T) / 2)
    root = (u * np.sqrt(np.maximum(e, 0))) @ u.T
    c = root @ b @ root
    cross = np.sqrt(np.maximum(np.linalg.eigvalsh((c + c.T) / 2), 0)).sum()
    return float(max(0., np.sum((m - n) ** 2) + np.trace(a) + np.trace(b) - 2 * cross))


def mmd(x, y, bandwidth):
    def kernel(a, b):
        dsq = np.maximum(((a[:, None, :] - b[None, :, :]) ** 2).sum(-1), 0)
        return np.exp(-dsq / (2 * bandwidth ** 2))
    xx, yy, xy = kernel(x, x), kernel(y, y), kernel(x, y)
    return float((xx.sum() - np.trace(xx)) / (len(x) * (len(x) - 1))
                 + (yy.sum() - np.trace(yy)) / (len(y) * (len(y) - 1)) - 2 * xy.mean())


vq = VQVAE().to(DEVICE)
opt = torch.optim.Adam(vq.parameters(), lr=2e-3)
for epoch in range(EPOCHS_VQ):
    vq.train()
    total = 0.
    for x, _ in train_loader:
        x = x.to(DEVICE)
        rec, codebook, commitment, _ = vq(x)
        loss = F.mse_loss(rec, x) + codebook + .25 * commitment
        opt.zero_grad(set_to_none=True)
        loss.backward()
        opt.step()
        total += loss.item() * len(x)
    print('VQ época', epoch + 1, 'pérdida', round(total / len(train), 5), flush=True)

ztrain, qtrain, ctrain, xtrain = extract(vq, train_ordered)
ztest, qtest, ctest, xtest = extract(vq, test_loader)
mean = ztrain.mean((0, 1))
std = ztrain.std((0, 1), unbiased=False).clamp_min(1e-5)
assert torch.allclose((ztest[:2] - mean) / std * std + mean, ztest[:2], atol=1e-6)
mse_cont = stats(vq, ztest, xtest)
mse_vq = stats(vq, qtest, xtest)
print('Reconstrucción MSE test z_e / z_q:', mse_cont, mse_vq, flush=True)

prior = CausalPrior().to(DEVICE)
mar = MAR().to(DEVICE)
prior.eval()
mar.eval()
with torch.no_grad():
    original = ctest[:2].to(DEVICE)
    changed = original.clone()
    changed[:, 20:] = (changed[:, 20:] + 1) % K
    assert torch.allclose(prior(shifted(original))[:, :21], prior(shifted(changed))[:, :21], atol=1e-6)
    z = ((ztest[:2] - mean) / std).to(DEVICE)
    hidden = torch.zeros(2, N, dtype=torch.bool, device=DEVICE)
    hidden[:, 10:30] = True
    changed_z = z.clone()
    changed_z[hidden] += 1000
    assert torch.allclose(mar.context(z, hidden), mar.context(changed_z, hidden), atol=1e-6)
print('Pruebas de causalidad y ocultación: superadas', flush=True)

opt_prior = torch.optim.AdamW(prior.parameters(), lr=3e-4)
opt_mar = torch.optim.AdamW(mar.parameters(), lr=3e-4)
alpha = (1 - torch.linspace(1e-4, .02, T, device=DEVICE)).cumprod(0)
assert alpha[-1] < 1e-3
data = TensorDataset(ctrain, (ztrain - mean) / std)
loader = DataLoader(data, batch_size=BS, shuffle=True, num_workers=0)
prior_updates = mar_updates = 0
for epoch in range(EPOCHS_PRIOR):
    prior.train()
    mar.train()
    ce_sum = diff_sum = ntok = nvalues = 0
    for codes, z in loader:
        codes, z = codes.to(DEVICE), z.to(DEVICE)
        logits = prior(shifted(codes))
        ce = F.cross_entropy(logits.reshape(-1, K), codes.reshape(-1))
        opt_prior.zero_grad(set_to_none=True)
        ce.backward()
        assert prior.head.weight.grad is not None and torch.isfinite(prior.head.weight.grad).all()
        assert prior.head.weight.grad.abs().sum() > 0
        nn.utils.clip_grad_norm_(prior.parameters(), 1.)
        opt_prior.step()
        prior_updates += 1
        # Al menos una posición oculta por imagen; nunca se usa z oculto en el contexto.
        prob = torch.rand(len(z), 1, device=DEVICE)
        hidden = torch.rand(len(z), N, device=DEVICE) < prob
        hidden[:, 0] = True
        context = mar.context(z, hidden)
        target = z[hidden]
        ts = torch.randint(T, (len(target),), device=DEVICE)
        noise = torch.randn_like(target)
        at = alpha[ts, None]
        zt = at.sqrt() * target + (1 - at).sqrt() * noise
        loss = F.mse_loss(mar.eps(zt, ts, context[hidden]), noise)
        opt_mar.zero_grad(set_to_none=True)
        loss.backward()
        assert mar.head[-1].weight.grad is not None and torch.isfinite(mar.head[-1].weight.grad).all()
        assert mar.head[-1].weight.grad.abs().sum() > 0
        assert mar.projection.weight.grad is not None and torch.isfinite(mar.projection.weight.grad).all()
        nn.utils.clip_grad_norm_(mar.parameters(), 1.)
        opt_mar.step()
        mar_updates += 1
        ce_sum += ce.item() * codes.numel()
        diff_sum += loss.item() * target.numel()
        ntok += codes.numel()
        nvalues += target.numel()
    print('Prior época', epoch + 1, 'nats/código', round(ce_sum / ntok, 4),
          'MSE ruido MAR', round(diff_sum / nvalues, 4), flush=True)

prior.eval()
mar.eval()
vq.eval()
with torch.no_grad():
    ce_sum = ce_count = 0
    for codes in ctest.split(BS):
        codes = codes.to(DEVICE)
        ce_sum += F.cross_entropy(prior(shifted(codes)).reshape(-1, K), codes.reshape(-1), reduction='sum').item()
        ce_count += codes.numel()
    test_ce = ce_sum / ce_count
    gen = torch.Generator(device=DEVICE).manual_seed(2027)
    loss_sum = value_count = 0
    for zcpu in ztest.split(BS):
        z = ((zcpu - mean) / std).to(DEVICE)
        hidden = torch.rand(z.shape[:2], generator=gen, device=DEVICE) < .5
        hidden[:, 0] = True
        targets = z[hidden]
        ts = torch.randint(T, (len(targets),), generator=gen, device=DEVICE)
        noise = torch.randn(targets.shape, generator=gen, device=DEVICE)
        at = alpha[ts, None]
        loss_sum += F.mse_loss(mar.eps(at.sqrt() * targets + (1 - at).sqrt() * noise,
                                      ts, mar.context(z, hidden)[hidden]), noise, reduction='sum').item()
        value_count += targets.numel()
    loss_test = loss_sum / value_count
    # La evaluación del prior discreto y la del score no son verosimilitudes comparables.
    torch.manual_seed(2028)
    ids = torch.full((IMAGE_COUNT, 1), K, dtype=torch.long, device=DEVICE)
    for i in range(N):
        probs = prior(ids).softmax(-1)[:, -1]
        ids = torch.cat((ids, torch.multinomial(probs, 1)), dim=1)
    vq_samples = vq.decode(vq.codebook(ids[:, 1:]))
    torch.manual_seed(2029)
    known = torch.zeros(IMAGE_COUNT, N, D, device=DEVICE)
    hidden = torch.ones(IMAGE_COUNT, N, dtype=torch.bool, device=DEVICE)
    # Una permutación común fija simplifica la comparación de costes entre muestras.
    order = torch.randperm(N, device=DEVICE)
    schedule = torch.linspace(T - 1, 0, DIFF_STEPS, device=DEVICE).round().long()
    assert torch.unique(schedule).numel() == DIFF_STEPS
    assert schedule[0] == T - 1 and (DIFF_STEPS == 1 or schedule[-1] == 0)
    head_calls = context_calls = 0
    for group in torch.tensor_split(order, GROUPS):
        if not len(group):
            continue
        context = mar.context(known, hidden)[:, group]
        context_calls += 1
        current = torch.randn(IMAGE_COUNT, len(group), D, device=DEVICE)
        for j, t in enumerate(schedule):
            time = torch.full((IMAGE_COUNT, len(group)), int(t), device=DEVICE, dtype=torch.long)
            eps = mar.eps(current, time, context)
            head_calls += 1
            a = alpha[t]
            x0 = (current - (1 - a).sqrt() * eps) / a.sqrt()
            if j + 1 == len(schedule):
                current = x0
            else:
                a_next = alpha[schedule[j + 1]]
                current = a_next.sqrt() * x0 + (1 - a_next).sqrt() * eps
        known[:, group] = current
        hidden[:, group] = False
    assert not hidden.any() and context_calls == GROUPS and head_calls == GROUPS * DIFF_STEPS
    mar_samples = vq.decode(known * std.to(DEVICE) + mean.to(DEVICE))

test_features = features(xtest[:IMAGE_COUNT])
training_features = features(xtrain[:min(256, len(xtrain))])
assert frechet(test_features, test_features) < 1e-5
pair = ((training_features[:, None] - training_features[None, :]) ** 2).sum(-1)
positive = pair[np.triu_indices(len(pair), 1)]
positive = positive[positive > 0]
bandwidth = float(np.sqrt(np.median(positive))) if len(positive) else 1.
results = {}
for name, samples in [('vq_causal', vq_samples), ('mar_continuo', mar_samples)]:
    x = samples.cpu().clamp(0, 1)
    f = features(x)
    results[name] = {'frechet_pool_7x7': frechet(f, test_features),
                     'mmd_rbf_insesgado': mmd(f, test_features, bandwidth)}
    utils.save_image(x, OUT / f'{name}.png', nrow=min(8, IMAGE_COUNT))
utils.save_image(xtest[:IMAGE_COUNT], OUT / 'test.png', nrow=min(8, IMAGE_COUNT))
report = {'seed_model': SEED, 'seed_test_noise_masks': 2027,
          'seed_vq_generation': 2028, 'seed_mar_generation': 2029,
          'versions': {'python': platform.python_version(), 'torch': torch.__version__,
                       'numpy': np.__version__},
          'quick': QUICK, 'train': len(train), 'test': len(test), 'sample_count': IMAGE_COUNT,
          'vq_epochs': EPOCHS_VQ, 'prior_epochs': EPOCHS_PRIOR,
          'parameters': {'vq': sum(p.numel() for p in vq.parameters()),
                         'vq_prior': sum(p.numel() for p in prior.parameters()),
                         'mar': sum(p.numel() for p in mar.parameters())},
          'updates': {'vq_prior': prior_updates, 'mar': mar_updates},
          'test_reconstruction_mse_z_e': mse_cont, 'test_reconstruction_mse_z_q': mse_vq,
          'test_ce_nats_per_code': test_ce, 'test_mar_noise_mse': loss_test,
          'train_bandwidth_rbf': bandwidth, 'evaluation': results,
          'generation_calls': {'vq_transformer': N, 'mar_transformer': context_calls,
                               'mar_mlp': head_calls, 'batch_size_images': IMAGE_COUNT,
                               'mar_tokens_total_per_image': N, 'decoder_each_method': 1},
          'warning': 'Fréchet calculado en píxeles reducidos, no FID; MMD insesgado puede ser negativo.'}
with (OUT / 'report.json').open('w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
torch.save({'vq': vq.state_dict(), 'vq_prior': prior.state_dict(), 'mar': mar.state_dict(),
            'latent_mean': mean, 'latent_std': std, 'report': report}, OUT / 'checkpoint.pt')
print(json.dumps(report, ensure_ascii=False, indent=2), flush=True)
if DEVICE.type == 'cuda':
    torch.cuda.empty_cache()
