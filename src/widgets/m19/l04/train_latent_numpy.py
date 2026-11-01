import json
import os
from pathlib import Path

os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
import numpy as np

root = Path(os.environ.get('ORYON_MNIST_ROOT', './data')) / 'MNIST' / 'raw'
train_images = np.memmap(root / 'train-images-idx3-ubyte', mode='r', dtype=np.uint8, offset=16, shape=(60000, 784))
train_labels = np.memmap(root / 'train-labels-idx1-ubyte', mode='r', dtype=np.uint8, offset=8, shape=(60000,))
test_images = np.memmap(root / 't10k-images-idx3-ubyte', mode='r', dtype=np.uint8, offset=16, shape=(10000, 784))
rng = np.random.default_rng(29)
indices = rng.permutation(len(train_images))[:6000]
x_train = np.asarray(train_images[indices], dtype=np.float32) / 255
x_test = np.asarray(test_images[:1000], dtype=np.float32) / 255
labels = np.asarray(train_labels[indices[:1000]], dtype=int)

def weight(a, b):
    return (rng.normal(size=(a, b)) * np.sqrt(2 / a)).astype(np.float32)

params = {'e1': weight(784, 64), 'eb1': np.zeros(64, np.float32),
          'e2': weight(64, 2), 'eb2': np.zeros(2, np.float32),
          'd1': weight(2, 64), 'db1': np.zeros(64, np.float32),
          'd2': weight(64, 784), 'db2': np.zeros(784, np.float32)}
mom = {k: np.zeros_like(v) for k, v in params.items()}
vel = {k: np.zeros_like(v) for k, v in params.items()}

def forward(x):
    h = np.maximum(x @ params['e1'] + params['eb1'], 0)
    z = h @ params['e2'] + params['eb2']
    g = np.maximum(z @ params['d1'] + params['db1'], 0)
    logits = g @ params['d2'] + params['db2']
    out = 1 / (1 + np.exp(-np.clip(logits, -30, 30)))
    return h, z, g, out

step = 0
for epoch in range(15):
    order = rng.permutation(len(x_train))
    for start in range(0, len(order), 128):
        x = x_train[order[start:start + 128]]
        h, z, g, out = forward(x)
        dl = 2 * (out - x) * out * (1 - out) / (len(x) * 784)
        grads = {'d2': g.T @ dl, 'db2': dl.sum(axis=0)}
        dg = (dl @ params['d2'].T) * (g > 0)
        grads['d1'], grads['db1'] = z.T @ dg, dg.sum(axis=0)
        dz = dg @ params['d1'].T
        grads['e2'], grads['eb2'] = h.T @ dz, dz.sum(axis=0)
        dh = (dz @ params['e2'].T) * (h > 0)
        grads['e1'], grads['eb1'] = x.T @ dh, dh.sum(axis=0)
        step += 1
        for key in params:
            mom[key] = 0.9 * mom[key] + 0.1 * grads[key]
            vel[key] = 0.999 * vel[key] + 0.001 * grads[key] ** 2
            params[key] -= 0.001 * (mom[key] / (1 - 0.9 ** step)) / (np.sqrt(vel[key] / (1 - 0.999 ** step)) + 1e-8)
    print('época', epoch + 1, 'MSE del último lote:', round(float(np.mean((out - x) ** 2)), 5))

_, points, _, _ = forward(x_train[:1000])
test_mse = float(np.mean((forward(x_test)[-1] - x_test) ** 2))

def rounded(x):
    return np.round(x.astype(np.float64), 6).tolist()

artifact = {
    'dataset': 'MNIST', 'seed': 29, 'train_count': 6000, 'epochs': 15,
    'test_count': 1000, 'test_mse': test_mse,
    'points': rounded(points), 'labels': labels.tolist(),
    'decoder_w1': rounded(params['d1'].T), 'decoder_b1': rounded(params['db1']),
    'decoder_w2': rounded(params['d2'].T), 'decoder_b2': rounded(params['db2']),
}
out = Path('src/widgets/m19/l04/latent-data.json')
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(artifact, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('MSE test:', round(test_mse, 5), '| códigos mostrados:', len(points))
print('Intervalos latentes:', np.round(points.min(axis=0), 3), np.round(points.max(axis=0), 3))
print('Datos y decoder:', out)
