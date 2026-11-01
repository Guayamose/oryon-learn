"""Comparación de sampler con idéntico número de evaluaciones de score."""
N = 256
STEPS_EACH = 30
EPS = 0.0005
STEPS_TOTAL = len(SIGMAS) * STEPS_EACH
initial_rng = np.random.default_rng(1620)
initial = initial_rng.normal(size=(N, 2)) * SIGMAS[0]


def sample(params, levels, steps, initial_points, seed):
    rng = np.random.default_rng(seed)
    x = initial_points.copy()
    for sigma in levels:
        h = EPS * (sigma / SIGMAS[-1]) ** 2
        for _ in range(steps):
            x += .5 * h * score(params, x, sigma) + np.sqrt(h) * rng.normal(size=x.shape)
    # Tweedie aproxima la media limpia posterior en el último nivel.
    return x, x + levels[-1] ** 2 * score(params, x, levels[-1])


annealed_noisy, annealed = sample(multi, SIGMAS, STEPS_EACH, initial, 1621)
one_noisy, one = sample(single, SIGMAS[-1:], STEPS_TOTAL, initial, 1621)


def diagnostics(x):
    distances = np.sqrt(np.sum((x[:, None, :] - CENTERS[None, :, :]) ** 2, axis=2))
    nearest = np.argmin(distances, axis=1)
    within = distances[np.arange(len(x)), nearest] < .5
    return np.bincount(nearest[within], minlength=4), float(np.mean(within))


for name, points in (('recocido', annealed), ('un nivel', one), ('test real', held_out)):
    counts, fraction = diagnostics(points)
    print(f'{name}: n={len(points)}; fracción a menos de 0.5 de un centro={fraction:.3f}; cuentas={counts.tolist()}')
print(f'Cada sampler usa {STEPS_TOTAL} evaluaciones por partícula y una adicional para Tweedie; ε={EPS}.')
print('Son diagnósticos del experimento corto, no una medida completa de calidad ni garantía de convergencia.')
