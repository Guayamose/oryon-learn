"""Entrena cuatro VAE con decodificador autorregresivo y registra sus KL."""
import json
import os
from pathlib import Path

os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
import numpy as np
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

digits = load_digits()
images = (digits.data >= 8).astype(np.float32)
train_ids, test_ids = train_test_split(np.arange(len(images)), test_size=0.2,
                                       random_state=7, stratify=digits.target)
train, test = images[train_ids], images[test_ids]
D, H, Z = 64, 48, 4
epochs, batch_size = 80, 64
free_nats, anneal_epochs, active_threshold = 0.15, 30, 0.01
target_beta = float(os.environ.get('ORYON_ACTIVE_BETA', '4'))

def run(anneal, free):
    rng = np.random.default_rng(47)
    def w(a, b, scale):
        return rng.normal(0, scale, (a, b)).astype(np.float32)
    degrees = rng.integers(1, D, H)
    mask_in = (np.arange(1, D + 1)[:, None] <= degrees[None, :]).astype(np.float32)
    mask_out = (degrees[:, None] < np.arange(1, D + 1)[None, :]).astype(np.float32)
    assert not np.any((mask_in @ mask_out)[np.tril_indices(D)]), 'la máscara permite ver el presente o el futuro'
    p = {'e': w(D, H, 0.06), 'eb': np.zeros(H, np.float32),
         'mu': w(H, Z, 0.06), 'mb': np.zeros(Z, np.float32),
         'lv': w(H, Z, 0.06), 'lb': np.zeros(Z, np.float32),
         'di': w(D, H, 0.06), 'dz': w(Z, H, 0.02), 'db': np.zeros(H, np.float32),
         'do': w(H, D, 0.06), 'zo': w(Z, D, 0.02), 'ob': np.zeros(D, np.float32)}
    mom = {k: np.zeros_like(v) for k, v in p.items()}
    vel = {k: np.zeros_like(v) for k, v in p.items()}

    def encode(a):
        h = np.tanh(a @ p['e'] + p['eb'])
        mu = h @ p['mu'] + p['mb']
        raw = h @ p['lv'] + p['lb']
        return h, mu, np.clip(raw, -8, 4), raw

    def kl_dim(mu, logvar):
        return 0.5 * (mu*mu + np.exp(logvar) - 1 - logvar)

    def objective(x, epsilon, beta):
        _, mu, logvar, _ = encode(x)
        z = mu + np.exp(0.5 * logvar) * epsilon
        hd = np.tanh(x @ (p['di'] * mask_in) + z @ p['dz'] + p['db'])
        logits = hd @ (p['do'] * mask_out) + z @ p['zo'] + p['ob']
        nll = np.sum(np.logaddexp(0, logits) - x * logits) / len(x)
        per_dim = kl_dim(mu, logvar).mean(axis=0)
        rate = np.maximum(per_dim, free_nats).sum() if free else per_dim.sum()
        return float(nll + beta * rate)

    record = []
    step = 0
    for epoch in range(epochs):
        beta = target_beta * min(1.0, (epoch + 1) / anneal_epochs) if anneal else target_beta
        order = rng.permutation(len(train))
        for start in range(0, len(order), batch_size):
            x = train[order[start:start + batch_size]]
            h, mu, logvar, raw = encode(x)
            eps = rng.normal(size=mu.shape).astype(np.float32)
            std = np.exp(0.5 * logvar)
            z = mu + std * eps
            hd = np.tanh(x @ (p['di'] * mask_in) + z @ p['dz'] + p['db'])
            logits = hd @ (p['do'] * mask_out) + z @ p['zo'] + p['ob']
            prob = 1 / (1 + np.exp(-np.clip(logits, -30, 30)))
            delta = (prob - x) / len(x)
            grads = {'do': (hd.T @ delta) * mask_out, 'zo': z.T @ delta, 'ob': delta.sum(axis=0)}
            dhd = (delta @ (p['do'] * mask_out).T) * (1 - hd*hd)
            grads['di'] = (x.T @ dhd) * mask_in
            grads['dz'], grads['db'] = z.T @ dhd, dhd.sum(axis=0)
            dz = delta @ p['zo'].T + dhd @ p['dz'].T
            gate = (kl_dim(mu, logvar).mean(axis=0) > free_nats).astype(np.float32) if free else np.ones(Z, np.float32)
            dmu = dz + beta * mu * gate / len(x)
            dlv = (0.5 * dz * std * eps + beta * 0.5 * (np.exp(logvar) - 1) * gate / len(x)) * ((raw >= -8) & (raw <= 4))
            grads['mu'], grads['mb'] = h.T @ dmu, dmu.sum(axis=0)
            grads['lv'], grads['lb'] = h.T @ dlv, dlv.sum(axis=0)
            dh = (dmu @ p['mu'].T + dlv @ p['lv'].T) * (1 - h*h)
            grads['e'], grads['eb'] = x.T @ dh, dh.sum(axis=0)
            if step == 0:
                checks = [('e', (0, 0)), ('mu', (0, 0)), ('lv', (0, 0)),
                          ('di', tuple(np.argwhere(mask_in)[0])), ('dz', (0, 0)),
                          ('do', tuple(np.argwhere(mask_out)[0])), ('zo', (0, 0))]
                for key, idx in checks:
                    old = p[key][idx].copy()
                    p[key][idx] = old + 0.002
                    above = objective(x, eps, beta)
                    p[key][idx] = old - 0.002
                    below = objective(x, eps, beta)
                    p[key][idx] = old
                    numeric = (above - below) / 0.004
                    assert np.isclose(numeric, grads[key][idx], rtol=0.05, atol=0.01), (key, numeric, grads[key][idx])
            step += 1
            for key in p:
                mom[key] = 0.9 * mom[key] + 0.1 * grads[key]
                vel[key] = 0.999 * vel[key] + 0.001 * grads[key] ** 2
                p[key] -= 0.001 * (mom[key] / (1 - 0.9 ** step)) / (np.sqrt(vel[key] / (1 - 0.999 ** step)) + 1e-8)
        _, mu_test, lv_test, _ = encode(test)
        kl = kl_dim(mu_test, lv_test).mean(axis=0)
        mean_variance = mu_test.var(axis=0)
        record.append({'epoch': epoch + 1, 'beta': beta,
                       'kl': kl.astype(float).tolist(),
                       'mean_variance': mean_variance.astype(float).tolist()})
    print('recocido', anneal, 'free bits', free, '| KL final', np.round(kl, 4),
          '| unidades activas', int(np.sum(mean_variance > active_threshold)))
    return {'anneal': anneal, 'free': free, 'epochs': record}

results = [run(anneal, free) for anneal in (False, True) for free in (False, True)]
data = {'dataset': 'sklearn digits binarizados con umbral >=8', 'train_count': len(train),
        'test_count': len(test), 'seed': 47, 'latent_dim': Z, 'epochs': epochs,
        'anneal_epochs': anneal_epochs, 'free_nats': free_nats, 'active_threshold': active_threshold, 'target_beta': target_beta,
        'results': results}
path = Path('src/widgets/m19/l06/active-data.json')
path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('datos exportados:', path)
