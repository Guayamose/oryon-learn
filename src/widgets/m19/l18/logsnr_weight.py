"""Cambio de variable a log SNR y control por cuadratura y Monte Carlo."""


def continuous_cosine(u, offset=.008):
    u = np.asarray(u, dtype=np.float64)
    theta = (u + offset) / (1 + offset) * np.pi / 2
    theta0 = offset / (1 + offset) * np.pi / 2
    abar = (np.cos(theta) / np.cos(theta0)) ** 2
    derivative = -np.pi / (2 * (1 + offset)) * np.sin(2 * theta) / np.cos(theta0) ** 2
    lam = np.log(abar) - np.log1p(-abar)
    dlam = derivative / (abar * (1 - abar))
    return abar, lam, dlam


def relative_factor(kind, abar):
    if np.any(abar <= 0) or np.any(abar >= 1):
        raise ValueError('Los factores se expresan solo en el interior 0<ᾱ<1')
    if kind == 'epsilon':
        return np.ones_like(abar)
    if kind == 'x0':
        return (1 - abar) / abar
    if kind == 'v':
        return 1 / abar
    if kind == 'score':
        return 1 / (1 - abar)
    raise ValueError('Parametrización desconocida')


def min_snr_weight(kind, abar, gamma=5.):
    snr = abar / (1 - abar)
    clipped = np.minimum(snr, gamma)
    if kind == 'epsilon':
        return clipped / snr
    if kind == 'x0':
        return clipped
    if kind == 'v':
        return clipped / (snr + 1)
    raise ValueError('Min-SNR aquí solo está definido para ε, x₀ y v')


def integral(y, x):
    return np.sum((y[1:] + y[:-1]) * np.diff(x) / 2)


lo, hi = .02, .98
u = np.linspace(lo, hi, 30001)
abar_grid, lam, dlam = continuous_cosine(u)
assert np.all(np.diff(lam) < 0) and np.all(dlam < 0)
pdf_uniform = np.full_like(u, 1 / (hi - lo))
pdf_tilted = 2 * u / (hi * hi - lo * lo)

# Para cada parametrización, su receta Min-SNR induce el mismo peso relativo
# al error de ε, siempre que las predicciones se correspondan exactamente.
effective = [min_snr_weight(kind, abar_grid) * relative_factor(kind, abar_grid)
             for kind in ('epsilon', 'x0', 'v')]
assert np.allclose(effective[0], effective[1]) and np.allclose(effective[0], effective[2])
weight = effective[0]
pdf = pdf_tilted
density = pdf * weight / np.abs(dlam)
by_time = integral(pdf * weight, u)
by_logsnr = integral(density[::-1], lam[::-1])
assert abs(by_time - by_logsnr) < 1e-7

# Muestra de un pdf proporcional a t en el intervalo acotado; nueva semilla.
mc_rng = np.random.default_rng(1802)
draws = np.sqrt(lo * lo + (hi * hi - lo * lo) * mc_rng.random(100000))
abar_mc = continuous_cosine(draws)[0]
mc = np.mean(min_snr_weight('v', abar_mc) * relative_factor('v', abar_mc))
assert abs(mc - by_time) < .006
print(f'Min-SNR γ=5 y p(t) proporcional a t: integral en t={by_time:.6f}; integral en log SNR={by_logsnr:.6f}; Monte Carlo={mc:.6f}.')
for name, p in (('uniforme', pdf_uniform), ('proporcional a t', pdf_tilted)):
    print(f'ε sin ponderar, p(t) {name}: integral={integral(p * relative_factor("epsilon", abar_grid), u):.6f}.')
print('La densidad expresada en log SNR incluye el jacobiano; no se evalúa en los extremos singulares.')
