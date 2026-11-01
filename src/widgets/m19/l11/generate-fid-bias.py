"""Experimento independiente: pares gaussianos y bootstrap de sus medias.

Ejecutar: python src/widgets/m19/l11/generate-fid-bias.py
Los percentiles bootstrap remuestrean experimentos, no ejemplos individuales.
"""
import json
from pathlib import Path

import numpy as np

NS = (32, 64, 128, 256)
DS = (2, 8, 16, 32)
REPEATS = 64
BOOTSTRAPS = 2000
rng = np.random.default_rng(191101)


def fid(x, y):
    a, b = np.cov(x, rowvar=False), np.cov(y, rowvar=False)
    eig, vec = np.linalg.eigh(a)
    root = (vec * np.sqrt(np.maximum(eig, 0))) @ vec.T
    middle = root @ b @ root
    trace_root = np.sqrt(np.maximum(np.linalg.eigvalsh(middle), 0)).sum()
    return float(np.sum((x.mean(0) - y.mean(0)) ** 2) + np.trace(a) + np.trace(b) - 2 * trace_root)


def kid(x, y):
    d, n = x.shape[1], len(x)
    xx, yy, xy = (1 + x @ x.T / d) ** 3, (1 + y @ y.T / d) ** 3, (1 + x @ y.T / d) ** 3
    return float((xx.sum() - np.trace(xx) + yy.sum() - np.trace(yy)) / (n * (n - 1)) - 2 * xy.mean())


def summary(values):
    v = np.array(values)
    means = v[rng.integers(0, len(v), size=(BOOTSTRAPS, len(v)))].mean(axis=1)
    return {'mean': float(v.mean()), 'lo': float(np.quantile(means, .025)), 'hi': float(np.quantile(means, .975))}


result = []
for d in DS:
    for n in NS:
        rows = [(fid(x, y), kid(x, y)) for x, y in
                ((rng.normal(size=(n, d)), rng.normal(size=(n, d))) for _ in range(REPEATS))]
        result.append({'dimension': d, 'n': n, 'fid': summary([r[0] for r in rows]), 'kid': summary([r[1] for r in rows])})
        print(d, n, result[-1]['fid'], result[-1]['kid'], flush=True)
Path(__file__).with_name('fid-bias-data.json').write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
