"""Solvers VE para una mezcla cuyo denoiser es analítico."""
import numpy as np
from scipy.integrate import solve_ivp
from scipy.special import logsumexp

MEANS = np.array([-1.5, 1.5])
WEIGHTS = np.array([.6, .4])
DATA_STD = .4


def denoise(x, sigma):
    variance = DATA_STD ** 2 + sigma ** 2
    diff = x[..., None] - MEANS
    logits = np.log(WEIGHTS) - diff ** 2 / (2 * variance)
    weights = np.exp(logits - logsumexp(logits, axis=-1, keepdims=True))
    posterior = MEANS + DATA_STD ** 2 / variance * diff
    return np.sum(weights * posterior, axis=-1)


def derivative(x, sigma):
    if sigma <= 0:
        raise ValueError('La EDO requiere σ>0')
    return (x - denoise(x, sigma)) / sigma


def edm_schedule(n, smin=.08, smax=3., rho=7.):
    if n < 1 or not 0 < smin < smax or rho <= 0:
        raise ValueError('Malla o extremos inválidos')
    return np.linspace(smax ** (1/rho), smin ** (1/rho), n+1) ** rho


def solve_explicit(initial, sigmas, method):
    x = initial.copy()
    calls = 0
    for s, target in zip(sigmas[:-1], sigmas[1:]):
        d = derivative(x, s); calls += 1
        h = target - s
        if method in ('euler', 'ddim'):
            # En coordenadas VE, DDIM determinista es Euler en σ.
            x = x + h * d
        elif method == 'heun':
            predicted = x + h * d
            d2 = derivative(predicted, target); calls += 1
            x = x + .5 * h * (d + d2)
        elif method == 'dpm2':
            # DPM-Solver-2 de ruido: punto medio en λ=-log σ, α=1.
            midpoint = np.sqrt(s * target)
            mid_x = x + (midpoint - s) * d
            d2 = derivative(mid_x, midpoint); calls += 1
            x = x + h * d2
        else:
            raise ValueError('Método desconocido')
    return x, calls


initial = np.array([-2.8, -1.2, 0., 1.1, 2.7])
reference = solve_ivp(lambda s, x: derivative(x, s), (3., .08), initial,
                      method='RK45', rtol=1e-11, atol=1e-12)
assert reference.success
truth = reference.y[:, -1]
for method in ('ddim', 'euler', 'heun', 'dpm2'):
    errors = []
    for n in (32, 64, 128):
        predicted, nfe = solve_explicit(initial, edm_schedule(n), method)
        errors.append(float(np.sqrt(np.mean((predicted-truth) ** 2))))
    orders = np.log2(np.array(errors[:-1]) / errors[1:])
    print(f'{method}: error RMS 32/64/128={errors[0]:.8f}/{errors[1]:.8f}/{errors[2]:.8f}; '
          f'órdenes={orders[0]:.3f}/{orders[1]:.3f}; NFE a 128={nfe}.')
assert np.allclose(solve_explicit(initial, edm_schedule(32), 'ddim')[0],
                   solve_explicit(initial, edm_schedule(32), 'euler')[0])
# Paso final explícito, sin evaluar la EDO en σ=0.
last, nfe = solve_explicit(initial, edm_schedule(128), 'heun')
clean = last - .08 * derivative(last, .08)
assert np.all(np.isfinite(clean)) and np.allclose(clean, denoise(last, .08))
print(f'RK45 referencia NFE={reference.nfev}, rtol=1e-11, atol=1e-12; último Euler a σ=0 finito.')
