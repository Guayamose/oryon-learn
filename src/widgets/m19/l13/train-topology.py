"""Entrena tres RealNVP en mezclas gaussianas; ejecutar con gpu_run.py.

Reutiliza las definiciones actuales de la celda m19-l12. La masa de la franja
es una frecuencia independiente, no una afirmación sobre soporte exacto.
"""
import hashlib
import json
import math
from pathlib import Path

import numpy as np

source_path = Path(__file__).resolve().parents[1] / 'l12' / 'realnvp_lab.py'
source = source_path.read_text(encoding='utf-8')
definitions, separator, _ = source.partition('\nlayers = init_layers()\n')
if not separator:
    raise ValueError('No se encontró el inicio del experimento en la fuente de m19-l12')
env = {}
exec(compile(definitions, str(source_path), 'exec'), env)
init_layers, loss_and_grad = env['init_layers'], env['loss_and_grad']
to_base, from_base, nll = env['to_base'], env['from_base'], env['nll']

sigma = 0.35
bridge_halfwidth = 0.35
train_count, test_count, sample_count = 2048, 1024, 8192
train_seed, test_seed, batch_seed, base_seed = 1311, 1312, 1313, 1314
steps, batch_size, rate = 1700, 128, 0.008
separations = [0.7, 1.5, 2.5]  # Medias en -a y +a, separación entre centros 2a.


def data(n, seed, a):
    rng = np.random.default_rng(seed)
    signs = 2 * rng.integers(0, 2, size=n) - 1
    points = rng.normal(0, sigma, (n, 2))
    points[:, 0] += signs * a
    return points


def target_nll(x, a):
    left = -np.sum(((x - np.array([-a, 0])) / sigma) ** 2, axis=1) / 2
    right = -np.sum(((x - np.array([a, 0])) / sigma) ** 2, axis=1) / 2
    return float(np.mean(-np.logaddexp(left, right) + np.log(2) + np.log(2 * np.pi * sigma ** 2)))


def target_bridge(a):
    def cdf(z):
        return (1 + math.erf(z / math.sqrt(2))) / 2
    # Por simetría ambas componentes dan la misma masa en la franja.
    return cdf((bridge_halfwidth - a) / sigma) - cdf((-bridge_halfwidth - a) / sigma)


def wilson(count, n):
    p, z = count / n, 1.959963984540054
    denominator = 1 + z * z / n
    midpoint = (p + z * z / (2 * n)) / denominator
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / denominator
    return [max(0.0, midpoint - half), min(1.0, midpoint + half)]


rows = []
for a in separations:
    layers = init_layers()
    train, test = data(train_count, train_seed, a), data(test_count, test_seed, a)
    before = nll(test, layers)
    rng = np.random.default_rng(batch_seed)
    names = ('w1', 'b1', 'w2', 'b2')
    moments = [{key: np.zeros_like(layer[key]) for key in names} for layer in layers]
    squared = [{key: np.zeros_like(layer[key]) for key in names} for layer in layers]
    for step in range(1, steps + 1):
        indices = rng.integers(0, train_count, batch_size)
        _, gradients = loss_and_grad(train[indices], layers)
        for layer, grad, m, v in zip(layers, gradients, moments, squared):
            for key in names:
                m[key] = 0.9 * m[key] + 0.1 * grad[key]
                v[key] = 0.999 * v[key] + 0.001 * grad[key] ** 2
                mhat = m[key] / (1 - 0.9 ** step)
                vhat = v[key] / (1 - 0.999 ** step)
                layer[key] -= rate * mhat / (np.sqrt(vhat) + 1e-8)
    base = np.random.default_rng(base_seed).normal(size=(sample_count, 2))
    samples, logdet_forward = from_base(base, layers)
    restored, reverse_logdet, _ = to_base(samples, layers)
    inverse_error = float(np.max(np.abs(restored - base)))
    logdet_error = float(np.max(np.abs(logdet_forward + reverse_logdet)))
    assert inverse_error < 1e-9 and logdet_error < 1e-9
    inside = np.abs(samples[:, 0]) < bridge_halfwidth
    hits = int(inside.sum())
    center_z, center_inverse_logdet, _ = to_base(np.zeros((1, 2)), layers)
    center_forward_logdet = -float(center_inverse_logdet[0])
    center_density = float(np.exp(-0.5 * (center_z * center_z).sum() - np.log(2 * np.pi)
                                  + center_inverse_logdet[0]))
    row = {'a': a, 'centers_distance': 2 * a, 'nll_test_before': before,
           'nll_train': nll(train, layers), 'nll_test': nll(test, layers),
           'target_nll_test': target_nll(test, a),
           'bridge_count': hits, 'bridge_n': sample_count, 'bridge_probability': hits / sample_count,
           'bridge_wilson_95': wilson(hits, sample_count), 'target_bridge_probability': target_bridge(a),
           'center_forward_logdet': center_forward_logdet, 'center_density': center_density,
           'sample_forward_logdet_mean': float(logdet_forward.mean()),
           'sample_forward_logdet_max_abs': float(np.max(np.abs(logdet_forward))),
           'inverse_error': inverse_error, 'logdet_error': logdet_error,
           'base_samples': base[:256].tolist(), 'sample_points': samples[:256].tolist(),
           'sample_forward_logdet': logdet_forward[:256].tolist(),
           'layers': [{'axis': layer['axis'], **{key: layer[key].tolist() for key in names}} for layer in layers]}
    rows.append(row)
    print(f'a={a}: NLL test {before:.4f} -> {row["nll_test"]:.4f}; puente {hits}/{sample_count}, '
          f'objetivo {row["target_bridge_probability"]:.6g}; logdet directo en centro {center_forward_logdet:.4f}', flush=True)

result = {'source_m19_l12': 'realnvp_lab.py',
          'source_sha256': hashlib.sha256(source.encode('utf-8')).hexdigest(),
          'target': 'Mezcla equiprobable N((-a,0),σ²I) y N((a,0),σ²I), σ=0.35',
          'component_sigma': sigma, 'bridge_halfwidth': bridge_halfwidth,
          'sample_count': sample_count, 'display_count': 256,
          'layer_count': env['LAYERS'], 'hidden_dim': env['HIDDEN'], 'scale_bound': env['SCALE_BOUND'],
          'support_note': 'Ambas gaussianas tienen densidad positiva en todo R²; no hay obstrucción topológica exacta.',
          'bridge_definition': '|x1| < 0.35; probabilidad marginal sobre x2',
          'bridge_interval': 'Wilson 95% para la frecuencia de 8192 muestras independientes del flujo',
          'logdet_direction': 'ruido a datos; centro calculado invirtiendo x=(0,0)',
          'train_count': train_count, 'test_count': test_count, 'train_seed': train_seed,
          'test_seed': test_seed, 'batch_seed': batch_seed, 'base_seed': base_seed,
          'steps': steps, 'batch_size': batch_size, 'learning_rate': rate,
          'rows': rows}
out = Path(__file__).resolve().parent / 'topology-trained.json'
out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
