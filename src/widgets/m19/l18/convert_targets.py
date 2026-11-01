"""Conversiones exactas de objetivos VP, con extremos explícitos."""
import numpy as np


def require_vp(a, sigma):
    if a < 0 or sigma < 0 or not np.isclose(a * a + sigma * sigma, 1, atol=1e-12, rtol=0):
        raise ValueError('Se requieren a, σ no negativos y a² + σ² = 1')


def from_v(xt, v, a, sigma):
    require_vp(a, sigma)
    return a * xt - sigma * v, sigma * xt + a * v


def from_epsilon(xt, eps, a, sigma):
    require_vp(a, sigma)
    if a == 0:
        raise ValueError('No se puede recuperar x₀ desde ε cuando a=0')
    return (xt - sigma * eps) / a, eps


def from_x0(xt, x0, a, sigma):
    require_vp(a, sigma)
    if sigma == 0:
        raise ValueError('No se puede recuperar ε desde x₀ cuando σ=0')
    return x0, (xt - a * x0) / sigma


def from_score(xt, score, a, sigma):
    require_vp(a, sigma)
    if sigma == 0:
        raise ValueError('La conversión del score de ruido requiere σ>0')
    return from_epsilon(xt, -sigma * score, a, sigma)


def score_from_epsilon(eps, sigma):
    if sigma <= 0:
        raise ValueError('La conversión al score requiere σ>0')
    return -eps / sigma


rng = np.random.default_rng(1801)
x0 = rng.normal(size=(1024, 3))
eps = rng.normal(size=x0.shape)
a, sigma = .6, .8
xt = a * x0 + sigma * eps
v = a * eps - sigma * x0
conditional_score = -eps / sigma
for fn, target in ((from_epsilon, eps), (from_x0, x0), (from_v, v), (from_score, conditional_score)):
    x_rec, e_rec = fn(xt, target, a, sigma)
    assert np.allclose(x_rec, x0, atol=1e-12, rtol=0)
    assert np.allclose(e_rec, eps, atol=1e-12, rtol=0)
# Un mismo error de v produce errores relacionados entre las parametrizaciones.
v_hat = v + rng.normal(size=v.shape) * .3
x_hat, e_hat = from_v(xt, v_hat, a, sigma)
ev = np.mean(np.sum((v_hat - v) ** 2, axis=1))
ex = np.mean(np.sum((x_hat - x0) ** 2, axis=1))
ee = np.mean(np.sum((e_hat - eps) ** 2, axis=1))
es = np.mean(np.sum((score_from_epsilon(e_hat, sigma) - conditional_score) ** 2, axis=1))
snr = a * a / (sigma * sigma)
assert np.allclose([ex, ev, es], [ee / snr, ee / (a * a), ee / (sigma * sigma)])
print(f'SNR={snr:.5f}: error ε={ee:.6f}, x₀={ex:.6f}, v={ev:.6f}, score={es:.6f}.')
# La rotación por v conserva información también en ambos extremos.
assert all(np.allclose(u, w) for u, w in zip(from_v(x0, eps, 1., 0.), (x0, eps)))
assert all(np.allclose(u, w) for u, w in zip(from_v(eps, -x0, 0., 1.), (x0, eps)))
for fn, args in ((from_epsilon, (eps, eps, 0., 1.)),
                 (from_x0, (x0, x0, 1., 0.)),
                 (from_score, (x0, conditional_score, 1., 0.))):
    try:
        fn(*args)
        raise AssertionError('La conversión singular debe rechazarse')
    except ValueError:
        pass
print('Conversión v finita en σ=0 y a=0; divisiones singulares rechazadas.')
