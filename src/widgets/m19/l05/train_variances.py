"""Entrena tres VAE gaussianos pequeños y exporta los datos del interactivo."""
import json
import os
from pathlib import Path

os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
import numpy as np
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split

digits = load_digits()
x = digits.data.astype(np.float32) / 16
train_ids, test_ids = train_test_split(np.arange(len(x)), test_size=0.2,
                                       random_state=7, stratify=digits.target)
train, test = x[train_ids], x[test_ids]
D, H, Z = 64, 48, 2
epochs, batch_size = 60, 64
variances = [0.005, 0.02, 0.1]

def fit(variance):
    rng = np.random.default_rng(41)
    def weight(a, b):
        return (rng.normal(size=(a, b)) * np.sqrt(1 / a)).astype(np.float32)
    p = {'e1': weight(D, H), 'eb1': np.zeros(H, np.float32),
         'mu': weight(H, Z), 'mb': np.zeros(Z, np.float32),
         'lv': weight(H, Z), 'lb': np.zeros(Z, np.float32),
         'd1': weight(Z, H), 'db1': np.zeros(H, np.float32),
         'd2': weight(H, D), 'db2': np.zeros(D, np.float32)}
    m = {k: np.zeros_like(v) for k, v in p.items()}
    v = {k: np.zeros_like(v) for k, v in p.items()}

    def encode(a):
        h = np.tanh(a @ p['e1'] + p['eb1'])
        mu = h @ p['mu'] + p['mb']
        raw = h @ p['lv'] + p['lb']
        return h, mu, np.clip(raw, -8, 4), raw

    def decode(z):
        h = np.tanh(z @ p['d1'] + p['db1'])
        logits = h @ p['d2'] + p['db2']
        out = 1 / (1 + np.exp(-np.clip(logits, -30, 30)))
        return h, out

    def objective(a, epsilon):
        _, mu, logvar, _ = encode(a)
        _, out = decode(mu + np.exp(0.5 * logvar) * epsilon)
        reconstruction = np.sum((out - a) ** 2) / (2 * variance * len(a))
        kl = 0.5 * np.sum(mu*mu + np.exp(logvar) - 1 - logvar) / len(a)
        return float(reconstruction + kl)

    step = 0
    for epoch in range(epochs):
        order = rng.permutation(len(train))
        for start in range(0, len(order), batch_size):
            a = train[order[start:start + batch_size]]
            h, mu, logvar, raw = encode(a)
            eps = rng.normal(size=mu.shape).astype(np.float32)
            std = np.exp(0.5 * logvar)
            z = mu + std * eps
            g, out = decode(z)
            delta = (out - a) * out * (1 - out) / (len(a) * variance)
            grads = {'d2': g.T @ delta, 'db2': delta.sum(axis=0)}
            dg = (delta @ p['d2'].T) * (1 - g*g)
            grads['d1'], grads['db1'] = z.T @ dg, dg.sum(axis=0)
            dz = dg @ p['d1'].T
            dmu = dz + mu / len(a)
            dlv = (0.5 * dz * std * eps + 0.5 * (np.exp(logvar) - 1) / len(a)) * ((raw >= -8) & (raw <= 4))
            grads['mu'], grads['mb'] = h.T @ dmu, dmu.sum(axis=0)
            grads['lv'], grads['lb'] = h.T @ dlv, dlv.sum(axis=0)
            dh = (dmu @ p['mu'].T + dlv @ p['lv'].T) * (1 - h*h)
            grads['e1'], grads['eb1'] = a.T @ dh, dh.sum(axis=0)
            if step == 0:
                # Mismo ruido para ambos lados: la diferencia comprueba el backward,
                # no la variación de Monte Carlo entre evaluaciones.
                for key in ('e1', 'mu', 'lv', 'd1', 'd2'):
                    old = p[key].flat[0].copy()
                    p[key].flat[0] = old + 0.002
                    above = objective(a, eps)
                    p[key].flat[0] = old - 0.002
                    below = objective(a, eps)
                    p[key].flat[0] = old
                    numeric = (above - below) / 0.004
                    assert np.isclose(numeric, grads[key].flat[0], rtol=0.03, atol=0.03), (key, numeric, grads[key].flat[0])
            step += 1
            for key in p:
                m[key] = 0.9 * m[key] + 0.1 * grads[key]
                v[key] = 0.999 * v[key] + 0.001 * grads[key] ** 2
                p[key] -= 0.001 * (m[key] / (1 - 0.9 ** step)) / (np.sqrt(v[key] / (1 - 0.999 ** step)) + 1e-8)

    _, mu, logvar, _ = encode(test)
    kl = 0.5 * np.sum(mu*mu + np.exp(logvar) - 1 - logvar, axis=1)
    eval_rng = np.random.default_rng(123)
    nll = np.zeros(len(test), dtype=np.float64)
    for _ in range(8):
        epsilon = eval_rng.normal(size=mu.shape).astype(np.float32)
        _, out = decode(mu + np.exp(0.5 * logvar) * epsilon)
        nll += np.sum((out - test) ** 2, axis=1) / (2 * variance) + D / 2 * np.log(2 * np.pi * variance)
    nll /= 8
    _, mean_reconstruction = decode(mu[:1])
    prior_z = np.random.default_rng(99).normal(size=(1, Z)).astype(np.float32)
    _, prior_mean = decode(prior_z)
    mse = float(np.mean((decode(mu)[1] - test) ** 2))
    result = {'variance': variance, 'test_mse_mean_z': mse, 'test_kl': float(kl.mean()),
              'test_reconstruction_nll': float(nll.mean()), 'test_elbo': float((-nll - kl).mean()),
              'reconstruction': np.round(mean_reconstruction[0], 6).tolist(),
              'prior_mean': np.round(prior_mean[0], 6).tolist()}
    print('varianza', variance, '| MSE', round(mse, 5), '| KL', round(result['test_kl'], 4),
          '| NLL reconstrucción', round(result['test_reconstruction_nll'], 4), '| ELBO', round(result['test_elbo'], 4))
    return result

models = [fit(variance) for variance in variances]
data = {'dataset': 'sklearn digits 8x8', 'train_count': len(train), 'test_count': len(test),
        'epochs': epochs, 'latent': Z, 'seed': 41, 'test_mc_samples': 8,
        'prior_seed': 99, 'reference_image': np.round(test[0], 6).tolist(), 'models': models}
path = Path('src/widgets/m19/l05/variance-data.json')
path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('datos exportados:', path)
