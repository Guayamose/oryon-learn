"""EBM 2D con bases radiales, gradiente contrastivo y cadenas persistentes."""
import json
import math
from pathlib import Path
import numpy as np
from threadpoolctl import threadpool_limits
threadpool_limits(limits=1)

DATA_SEED = 1411
BATCH_SEED = 1412
CHAIN_SEED = 1413
LAMBDA = 0.3
RADIUS = 0.65
LR = 0.08
DECAY = 0.001
STEPS = 400
CHAIN_STEPS = 16
STEP_SIZE = 0.04
N = 256
SNAPSHOTS = {1, 5, 20, 50, 100, 200, 400}
centers = np.array([(x, y) for x in (-2, -1, 0, 1, 2) for y in (-2, -1, 0, 1, 2)], dtype=np.float64)

def features(x):
    delta = x[:, None, :] - centers[None, :, :]
    return np.exp(-np.sum(delta * delta, axis=2) / (2 * RADIUS ** 2))

def energy(x, weights):
    return 0.5 * LAMBDA * np.sum(x * x, axis=1) - features(x) @ weights

def gradient(x, weights):
    delta = x[:, None, :] - centers[None, :, :]
    phi = np.exp(-np.sum(delta * delta, axis=2) / (2 * RADIUS ** 2))
    return LAMBDA * x + np.sum((phi * weights)[..., None] * delta, axis=1) / RADIUS ** 2

def dataset(n, seed):
    random = np.random.default_rng(seed)
    signs = 2 * random.integers(0, 2, n) - 1
    points = random.normal(0, 0.32, (n, 2))
    points[:, 0] += 1.4 * signs
    return points

train = dataset(4096, DATA_SEED)
batch_rng = np.random.default_rng(BATCH_SEED)
chain_rng = np.random.default_rng(CHAIN_SEED)
pool = chain_rng.normal(0, 1.5, (N, 2))
weights = np.zeros(len(centers))
frames = []
for update in range(1, STEPS + 1):
    indices = batch_rng.integers(0, len(train), N)
    positive = train[indices]
    restart = chain_rng.random(N) < 0.05
    pool[restart] = chain_rng.normal(0, 1.5, (int(restart.sum()), 2))
    for _ in range(CHAIN_STEPS):
        pool -= STEP_SIZE * gradient(pool, weights)
        pool += math.sqrt(2 * STEP_SIZE) * chain_rng.normal(size=pool.shape)
    positive_mean = features(positive).mean(axis=0)
    negative_mean = features(pool).mean(axis=0)
    before = weights.copy()
    after_positive = before + LR * positive_mean
    after_negative = after_positive - LR * (negative_mean + DECAY * before)
    weights = after_negative
    if update in SNAPSHOTS:
        frames.append({'step': update, 'before': before.tolist(), 'positive': after_positive.tolist(),
                       'negative': after_negative.tolist(), 'positive_points': positive.tolist(),
                       'negative_points': pool.tolist(),
                       'mean_positive_before': float(energy(positive, before).mean()),
                       'mean_positive_after_positive': float(energy(positive, after_positive).mean()),
                       'mean_negative_before_negative': float(energy(pool, after_positive).mean()),
                       'mean_negative_after_negative': float(energy(pool, after_negative).mean())})
        print(f'paso {update}: energia datos {frames[-1]["mean_positive_before"]:.4f} -> {frames[-1]["mean_positive_after_positive"]:.4f}, negativas {frames[-1]["mean_negative_before_negative"]:.4f} -> {frames[-1]["mean_negative_after_negative"]:.4f}', flush=True)

epsilon = 1e-5
test = np.array([[0.2, -0.4], [1.1, 0.3], [-1.4, -0.2]])
finite = np.column_stack([(energy(test + np.eye(2)[j] * epsilon, weights) - energy(test - np.eye(2)[j] * epsilon, weights)) / (2 * epsilon) for j in range(2)])
error = float(np.max(np.abs(finite - gradient(test, weights))))
assert error < 1e-8
result = {'data_seed': DATA_SEED, 'batch_seed': BATCH_SEED, 'chain_seed': CHAIN_SEED,
          'base_lambda': LAMBDA, 'radius': RADIUS, 'centers': centers.tolist(), 'lr': LR,
          'weight_decay': DECAY, 'train_count': len(train), 'batch_size': N, 'steps': STEPS,
          'chain_steps': CHAIN_STEPS, 'step_size': STEP_SIZE, 'restart_probability': 0.05,
          'restart_std': 1.5, 'data_definition': 'mezcla equiprobable N((±1.4,0),0.32² I)',
          'data_points': train[:256].tolist(), 'persistent_buffer': pool.tolist(),
          'frames': frames, 'gradient_error': error}
Path(__file__).with_name('ebm-trained.json').write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print('gradiente por diferencias centrales:', error, flush=True)
