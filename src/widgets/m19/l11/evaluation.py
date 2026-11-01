"""Métricas de muestras en un espacio de características declarado.

La distancia de Fréchet solo se llama FID cuando las características y el
preprocesado corresponden al protocolo Inception indicado.
"""
import numpy as np
from scipy.spatial.distance import cdist


def _features(x):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim != 2 or len(x) < 2 or x.shape[1] == 0 or not np.isfinite(x).all():
        raise ValueError('Se necesitan al menos dos vectores finitos por conjunto')
    return x


def frechet_gaussians(mean1, covariance1, mean2, covariance2):
    mean1, mean2 = np.asarray(mean1, dtype=np.float64), np.asarray(mean2, dtype=np.float64)
    a = np.asarray(covariance1, dtype=np.float64)
    b = np.asarray(covariance2, dtype=np.float64)
    if mean1.ndim != 1 or mean1.size == 0 or mean1.shape != mean2.shape or a.shape != b.shape or a.shape != (len(mean1), len(mean1)):
        raise ValueError('Dimensiones incompatibles')
    if not all(np.isfinite(x).all() for x in (mean1, mean2, a, b)):
        raise ValueError('Las medias y covarianzas deben ser finitas')
    if not np.allclose(a, a.T, rtol=1e-9, atol=1e-9) or not np.allclose(b, b.T, rtol=1e-9, atol=1e-9):
        raise ValueError('Las covarianzas deben ser simétricas')
    a, b = (a + a.T) / 2, (b + b.T) / 2
    values, vectors = np.linalg.eigh(a)
    values_b = np.linalg.eigvalsh(b)
    if values.min() < -1e-9 * max(1.0, np.abs(values).max()) or values_b.min() < -1e-9 * max(1.0, np.abs(values_b).max()):
        raise ValueError('La covarianza no es semidefinida positiva')
    root_a = (vectors * np.sqrt(np.maximum(values, 0))) @ vectors.T
    middle = root_a @ b @ root_a
    eigenvalues = np.linalg.eigvalsh((middle + middle.T) / 2)
    if eigenvalues.min() < -1e-9 * max(1.0, np.abs(eigenvalues).max()):
        raise ValueError('El producto de covarianzas no es semidefinido positivo')
    result = float(np.sum((mean1 - mean2) ** 2) + np.trace(a) + np.trace(b)
                   - 2 * np.sqrt(np.maximum(eigenvalues, 0)).sum())
    scale = max(1.0, np.sum((mean1 - mean2) ** 2) + abs(np.trace(a)) + abs(np.trace(b)))
    if result < -1e-8 * scale:
        raise ValueError('La distancia es negativa más allá de la tolerancia')
    return max(0.0, result)


def frechet_features(real, generated):
    real, generated = _features(real), _features(generated)
    if real.shape[1] != generated.shape[1]:
        raise ValueError('Las características deben tener la misma dimensión')
    return frechet_gaussians(real.mean(0), np.atleast_2d(np.cov(real, rowvar=False)),
                             generated.mean(0), np.atleast_2d(np.cov(generated, rowvar=False)))


def polynomial_mmd2(real, generated):
    real, generated = _features(real), _features(generated)
    if real.shape[1] != generated.shape[1]:
        raise ValueError('Las características deben tener la misma dimensión')
    dim = real.shape[1]
    a = (real @ real.T / dim + 1) ** 3
    b = (generated @ generated.T / dim + 1) ** 3
    cross = (real @ generated.T / dim + 1) ** 3
    m, n = len(real), len(generated)
    return float((a.sum() - np.trace(a)) / (m * (m - 1)) +
                 (b.sum() - np.trace(b)) / (n * (n - 1)) - 2 * cross.mean())


def precision_recall(real, generated, k=3):
    real, generated = _features(real), _features(generated)
    if real.shape[1] != generated.shape[1] or k < 1 or k >= min(len(real), len(generated)):
        raise ValueError('Dimensiones o número de vecinos incompatibles')
    def radii(x):
        distance = cdist(x, x, metric='sqeuclidean')
        np.fill_diagonal(distance, np.inf)
        return np.partition(distance, k - 1, axis=1)[:, k - 1]
    r_real, r_gen = radii(real), radii(generated)
    distance = cdist(real, generated, metric='sqeuclidean')
    precision = np.any(distance <= r_real[:, None], axis=0).mean()
    recall = np.any(distance <= r_gen[None, :], axis=1).mean()
    return float(precision), float(recall)


def evaluate(real, generated, k=3, repeats=100, seed=13):
    real, generated = _features(real), _features(generated)
    if repeats < 1:
        raise ValueError('repeats debe ser positivo')
    def metrics(x, y):
        p, r = precision_recall(x, y, k)
        return np.array([frechet_features(x, y), polynomial_mmd2(x, y), p, r])
    observed = metrics(real, generated)
    rng = np.random.default_rng(seed)
    bootstrap = np.stack([metrics(real[rng.integers(len(real), size=len(real))],
                                  generated[rng.integers(len(generated), size=len(generated))])
                          for _ in range(repeats)])
    lower, upper = np.percentile(bootstrap, [2.5, 97.5], axis=0)
    return {name: {'value': float(value), 'bootstrap_95': [float(low), float(high)]}
            for name, value, low, high in zip(('frechet', 'mmd2_poly', 'precision', 'recall'),
                                               observed, lower, upper)}
