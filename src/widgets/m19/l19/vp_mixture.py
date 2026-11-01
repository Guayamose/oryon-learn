"""VP-SDE y mezcla gaussiana con densidad, score y Jacobiano exactos."""
import numpy as np
from scipy.special import logsumexp, ndtr
from scipy.integrate import solve_ivp
from scipy.stats import kstest

WEIGHTS = np.array([.65, .35])
CENTERS = np.array([[-2., -1.], [2., 1.]])
STD0 = .35


def beta(t):
    return .1 + 4.9 * t


def parameters(t, dimension):
    if not 0 <= t <= 1 or dimension not in (1, 2):
        raise ValueError('Tiempo o dimensión inválidos')
    a = np.exp(-.5 * (.1 * t + 2.45 * t * t))
    return a * CENTERS[:, :dimension], a * a * STD0 ** 2 + 1 - a * a


def mix_fields(x, t):
    x = np.asarray(x, dtype=float)
    means, variance = parameters(t, x.shape[1])
    delta = means[None, :, :] - x[:, None, :]
    logits = np.log(WEIGHTS)[None, :] - np.sum(delta ** 2, axis=2) / (2 * variance)
    logp = logsumexp(logits, axis=1) - x.shape[1] * .5 * np.log(2 * np.pi * variance)
    responsibilities = np.exp(logits - logsumexp(logits, axis=1, keepdims=True))
    mean_delta = np.sum(responsibilities[:, :, None] * delta, axis=1)
    score = mean_delta / variance
    centered = delta - mean_delta[:, None, :]
    covariance = np.einsum('nk,nki,nkj->nij', responsibilities, centered, centered)
    jac = -np.eye(x.shape[1])[None, :, :] / variance + covariance / variance ** 2
    return logp, score, jac


def sample_marginal(t, n, dimension, seed):
    rng = np.random.default_rng(seed)
    means, variance = parameters(t, dimension)
    labels = rng.choice(len(WEIGHTS), size=n, p=WEIGHTS)
    return means[labels] + np.sqrt(variance) * rng.normal(size=(n, dimension))


def cdf_coordinate(values, t, coordinate=0):
    means, variance = parameters(t, 2)
    return np.sum(WEIGHTS * ndtr((np.asarray(values)[..., None] - means[:, coordinate]) / np.sqrt(variance)), axis=-1)


probe = np.array([[.3, -.7], [-.8, .2]])
step = 1e-5
_, analytic, jac = mix_fields(probe, .4)
for axis in range(2):
    move = np.zeros_like(probe); move[:, axis] = step
    lp, sp, _ = mix_fields(probe + move, .4)
    lm, sm, _ = mix_fields(probe - move, .4)
    assert np.allclose((lp - lm) / (2 * step), analytic[:, axis], atol=1e-8)
    assert np.allclose((sp - sm) / (2 * step), jac[:, :, axis], atol=1e-8)
print('Score y Jacobiano exactos verificados por diferencias centrales en dos puntos.')
print(f'Mezcla 2D: pesos {WEIGHTS.tolist()}, medias {CENTERS.tolist()}, σ₀={STD0}; β(t)=0.1+4.9t.')
