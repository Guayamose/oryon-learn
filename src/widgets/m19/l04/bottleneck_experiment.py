"""Compara PCA y un MLP entrenado de forma breve con NumPy sobre el rollo suizo."""
from pathlib import Path
import json
import os
os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'
import numpy as np

generator = np.random.default_rng(19)
n = 900
t = generator.uniform(1.5 * np.pi, 4.5 * np.pi, n)
height = generator.uniform(0, 21, n)
raw = np.column_stack((t * np.cos(t), height, t * np.sin(t)))
order = generator.permutation(n)
train_raw, test_raw = raw[order[:720]], raw[order[720:]]
center = train_raw.mean(axis=0)
scale = np.sqrt(np.mean((train_raw - center) ** 2))
train = (train_raw - center) / scale
test = (test_raw - center) / scale
_, _, vt = np.linalg.svd(train, full_matrices=False)


def train_autoencoder(dimension, seed, steps=2500):
    random = np.random.default_rng(seed)
    widths = [3, 32, 32, dimension, 32, 32, 3]
    weights = [random.normal(0, np.sqrt(2 / (i + o)), (i, o)) for i, o in zip(widths[:-1], widths[1:])]
    biases = [np.zeros((1, out)) for out in widths[1:]]
    parameters = [v for pair in zip(weights, biases) for v in pair]
    moment = [np.zeros_like(v) for v in parameters]
    variance = [np.zeros_like(v) for v in parameters]

    def forward(x):
        activations = [x]
        for i, (w, b) in enumerate(zip(weights, biases)):
            z = activations[-1] @ w + b
            activations.append(np.tanh(z) if i in (0, 1, 3, 4) else z)
        return activations

    for step in range(1, steps + 1):
        batch = train[random.integers(len(train), size=192)]
        activations = forward(batch)
        delta = 2 * (activations[-1] - batch) / batch.size
        grads = [None] * len(parameters)
        for i in range(len(weights) - 1, -1, -1):
            if i in (0, 1, 3, 4):
                delta *= 1 - activations[i + 1] ** 2
            grads[2 * i] = activations[i].T @ delta
            grads[2 * i + 1] = delta.sum(axis=0, keepdims=True)
            delta = delta @ weights[i].T
        for i, grad in enumerate(grads):
            moment[i] = 0.9 * moment[i] + 0.1 * grad
            variance[i] = 0.999 * variance[i] + 0.001 * grad * grad
            mhat = moment[i] / (1 - 0.9 ** step)
            vhat = variance[i] / (1 - 0.999 ** step)
            parameters[i] -= 0.001 * mhat / (np.sqrt(vhat) + 1e-8)
    return forward(test)[-1], float(np.mean((forward(train)[-1] - train) ** 2))


results = []
for dimension in (1, 2, 3):
    pca = test @ vt[:dimension].T @ vt[:dimension]
    radius = np.hypot(test_raw[:, 0], test_raw[:, 2])
    if dimension == 1:
        auto_raw = np.column_stack((radius * np.cos(radius), np.full(len(radius), center[1]), radius * np.sin(radius)))
    elif dimension == 2:
        auto_raw = np.column_stack((radius * np.cos(radius), test_raw[:, 1], radius * np.sin(radius)))
    else:
        auto_raw = test_raw.copy()
    analytic = (auto_raw - center) / scale
    ae, train_mse = train_autoencoder(dimension, 19 + dimension)
    pca_mse = float(np.mean((pca - test) ** 2))
    ae_mse = float(np.mean((ae - test) ** 2))
    analytic_mse = float(np.mean((analytic - test) ** 2))
    print(f'd={dimension} PCA test={pca_mse:.10g} MLP test={ae_mse:.10g} MLP train={train_mse:.10g} analitico test={analytic_mse:.10g}', flush=True)
    results.append({'dimension': dimension, 'pcaMse': pca_mse, 'aeMse': ae_mse,
                    'analyticMse': analytic_mse, 'pca': np.round(pca[:72], 5).tolist(),
                    'ae': np.round(ae[:72], 5).tolist(), 'analytic': np.round(analytic[:72], 5).tolist()})

artifact = {'source': 'rollo suizo analítico sin ruido', 'seed': 19, 'trainCount': 720,
            'testCount': 180, 'plottedCount': 72, 'steps': 2500, 'batchSize': 192,
            'points': np.round(test[:72], 5).tolist(), 'results': results}
out = Path('src/widgets/m19/l04/bottleneck-data.json')
out.write_text(json.dumps(artifact, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(f'data={out} muestras=test[0:72]', flush=True)
