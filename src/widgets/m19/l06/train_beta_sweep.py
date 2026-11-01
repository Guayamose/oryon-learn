"""Barrido corto β-VAE con NumPy y una hebra; exporta métricas e imágenes de test."""
import json
import os
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
import numpy as np

root = Path(os.environ.get('ORYON_FASHION_ROOT', os.environ.get('ORYON_DATA_ROOT', './data'))) / 'FashionMNIST' / 'raw'
train_file = root / 'train-images-idx3-ubyte'
test_file = root / 't10k-images-idx3-ubyte'
if not train_file.exists() or not test_file.exists():
    raise FileNotFoundError('Descarga Fashion-MNIST con torchvision antes de ejecutar el barrido.')
train_all = np.memmap(train_file, mode='r', dtype=np.uint8, offset=16, shape=(60000, 784))
test_all = np.memmap(test_file, mode='r', dtype=np.uint8, offset=16, shape=(10000, 784))
train_indices = np.random.default_rng(13).permutation(len(train_all))[:1024]
test_indices = np.random.default_rng(14).permutation(len(test_all))[:512]
train = (train_all[train_indices] >= 128).astype(np.float32)
test = (test_all[test_indices] >= 128).astype(np.float32)
betas = [0, 0.1, 0.25, 0.5, 1, 2, 4, 8, 16, 32, 64, 128]
seeds = [17, 29, 41]
epochs = 8
hidden = 48
latent = 8
batch_size = 128
verify = os.environ.get('ORYON_BETA_VERIFY') == '1'
if verify:
    train, test = train[:64], test[:16]
    betas, seeds, epochs, batch_size = [1], [17], 1, 32

def sigmoid(x):
    return 1 / (1 + np.exp(-np.clip(x, -35, 35)))

def initialize(random):
    def weights(a, b):
        return (random.standard_normal((a, b)) * np.sqrt(2 / (a + b))).astype(np.float32)
    def bias(n):
        return np.zeros((1, n), dtype=np.float32)
    return [weights(784, hidden), bias(hidden), weights(hidden, latent), bias(latent),
            weights(hidden, latent), bias(latent), weights(latent, hidden), bias(hidden),
            weights(hidden, 784), bias(784)]

def encode(x, p):
    h = np.maximum(0, x @ p[0] + p[1])
    mu = h @ p[2] + p[3]
    raw_lv = h @ p[4] + p[5]
    return h, mu, raw_lv, np.clip(raw_lv, -8, 8)

def decode(z, p):
    h = np.maximum(0, z @ p[6] + p[7])
    return h, h @ p[8] + p[9]

def loss_and_grads(x, eps, beta, p):
    h, mu, raw_lv, lv = encode(x, p)
    std = np.exp(0.5 * lv)
    z = mu + std * eps
    dec_h, logits = decode(z, p)
    distortion = np.logaddexp(0, logits) - x * logits
    kl = 0.5 * (mu * mu + np.exp(lv) - 1 - lv)
    loss = float(np.mean(distortion.sum(axis=1) + beta * kl.sum(axis=1)))
    batch = len(x)
    dout = (sigmoid(logits) - x) / batch
    grads = [None] * len(p)
    grads[8] = dec_h.T @ dout
    grads[9] = dout.sum(axis=0, keepdims=True)
    dhdec = (dout @ p[8].T) * (dec_h > 0)
    grads[6] = z.T @ dhdec
    grads[7] = dhdec.sum(axis=0, keepdims=True)
    dz = dhdec @ p[6].T
    dmu = dz + beta * mu / batch
    dlv = (0.5 * dz * std * eps + 0.5 * beta * (np.exp(lv) - 1) / batch) * ((raw_lv > -8) & (raw_lv < 8))
    grads[2] = h.T @ dmu
    grads[3] = dmu.sum(axis=0, keepdims=True)
    grads[4] = h.T @ dlv
    grads[5] = dlv.sum(axis=0, keepdims=True)
    dh = (dmu @ p[2].T + dlv @ p[4].T) * (h > 0)
    grads[0] = x.T @ dh
    grads[1] = dh.sum(axis=0, keepdims=True)
    return loss, grads

def images_uint8(images):
    return np.clip(np.rint(images * 255), 0, 255).astype(np.uint8).tolist()

def evaluate(p, seed):
    random = np.random.default_rng(seed + 101)
    distortion_sum = rate_sum = 0.0
    for start in range(0, len(test), 64):
        x = test[start:start + 64]
        _, mu, _, lv = encode(x, p)
        rate_sum += float((0.5 * (mu * mu + np.exp(lv) - 1 - lv)).sum())
        eps = random.standard_normal((len(x), 5, latent)).astype(np.float32)
        z = mu[:, None, :] + np.exp(0.5 * lv[:, None, :]) * eps
        _, logits = decode(z.reshape(-1, latent), p)
        logits = logits.reshape(len(x), 5, 784)
        distortion_sum += float((np.logaddexp(0, logits) - x[:, None, :] * logits).sum() / 5)
    _, mu, _, _ = encode(test[:2], p)
    _, rec_logits = decode(mu, p)
    prior = np.random.default_rng(seed + 202).standard_normal((2, latent)).astype(np.float32)
    _, generated_logits = decode(prior, p)
    return (rate_sum / len(test), distortion_sum / len(test),
            images_uint8(sigmoid(rec_logits)), images_uint8(sigmoid(generated_logits)))

if verify:
    # Contraste independiente por diferencias finitas de un elemento por tensor.
    check_rng = np.random.default_rng(91)
    params = [a.astype(np.float64) for a in initialize(check_rng)]
    check_x = (check_rng.uniform(size=(5, 784)) > 0.5).astype(np.float64)
    check_eps = check_rng.standard_normal((5, latent))
    _, grads = loss_and_grads(check_x, check_eps, 1.7, params)
    for i, parameter in enumerate(params):
        idx = tuple(check_rng.integers(n) for n in parameter.shape)
        old = parameter[idx]
        delta = 1e-5
        parameter[idx] = old + delta
        plus, _ = loss_and_grads(check_x, check_eps, 1.7, params)
        parameter[idx] = old - delta
        minus, _ = loss_and_grads(check_x, check_eps, 1.7, params)
        parameter[idx] = old
        numerical = (plus - minus) / (2 * delta)
        assert abs(numerical - grads[i][idx]) < 1e-5 + 1e-4 * abs(numerical), (i, numerical, grads[i][idx])
    print('Gradientes comprobados por diferencias finitas en los diez tensores.', flush=True)

results = []
for beta in betas:
    for seed in seeds:
        random = np.random.default_rng(seed)
        p = initialize(random)
        m = [np.zeros_like(w) for w in p]
        v = [np.zeros_like(w) for w in p]
        step = 0
        for epoch in range(epochs):
            order = random.permutation(len(train))
            for start in range(0, len(train), batch_size):
                x = train[order[start:start + batch_size]]
                eps = random.standard_normal((len(x), latent)).astype(np.float32)
                _, grads = loss_and_grads(x, eps, beta, p)
                step += 1
                for i, grad in enumerate(grads):
                    m[i] = 0.9 * m[i] + 0.1 * grad
                    v[i] = 0.999 * v[i] + 0.001 * grad * grad
                    mh = m[i] / (1 - 0.9 ** step)
                    vh = v[i] / (1 - 0.999 ** step)
                    p[i] -= 0.001 * mh / (np.sqrt(vh) + 1e-8)
        rate, distortion, reconstruction, generated = evaluate(p, seed)
        assert np.isfinite([rate, distortion]).all()
        results.append({'beta': beta, 'seed': seed, 'rate': rate, 'distortion': distortion,
                        'reconstruction': reconstruction, 'samples': generated})
        print('beta', beta, 'semilla', seed, 'test R', round(rate, 4),
              'D MC5', round(distortion, 4), flush=True)

if not verify:
    artifact = {'dataset': 'Fashion-MNIST, binarización fija ≥0.5', 'trainCount': len(train),
                'testCount': len(test), 'epochs': epochs, 'batchSize': batch_size,
                'latent': latent, 'beta': betas, 'seeds': seeds, 'mcSamples': 5,
                'originals': images_uint8(test[:2]), 'results': results}
    out = Path('src/widgets/m19/l06/beta-sweep-data.json')
    out.write_text(json.dumps(artifact, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('Artefacto:', out, '| 36 ejecuciones, 12 β, tres semillas', flush=True)
