"""EDE inversa, predictor-corrector y EDO en marginales conocidas."""


def drift(x, t, eta):
    score = mix_fields(x, t)[1]
    return -.5 * beta(t) * (x + (1 + eta ** 2) * score)


def reverse_euler(initial, n_steps, eta, seed, correct=False):
    if n_steps < 2 or n_steps % 2 or not 0 <= eta <= 1:
        raise ValueError('Usa un número par de pasos y 0≤η≤1')
    rng = np.random.default_rng(seed)
    x = initial.copy()
    checkpoints = [x.copy()]
    dt = 1 / n_steps
    for i in range(n_steps):
        time = 1 - i * dt
        x += -dt * drift(x, time, eta) + eta * np.sqrt(beta(time) * dt) * rng.normal(size=x.shape)
        if correct:
            next_time = max(0., time - dt)
            # Un corrector de Langevin con paso fijo, reversible para el score exacto
            # solo en el límite de paso pequeño; la discretización introduce sesgo.
            h = .002
            x += h * mix_fields(x, next_time)[1] + np.sqrt(2 * h) * rng.normal(size=x.shape)
        if i + 1 in (n_steps // 2, n_steps):
            checkpoints.append(x.copy())
    return np.stack(checkpoints)


def probability_flow(initial):
    shape = initial.shape
    def velocity(t, flat):
        return drift(flat.reshape(shape), t, 0).reshape(-1)
    solution = solve_ivp(velocity, (1., 0.), initial.ravel(), t_eval=[1., .5, 0.],
                         rtol=1e-5, atol=1e-6, method='RK45')
    if not solution.success:
        raise RuntimeError(solution.message)
    return solution.y.T.reshape(3, *shape), solution.nfev


def diagnostics(states, dimension):
    values = []
    for time, points in zip((1., .5, 0.), states):
        means, variance = parameters(time, dimension)
        expected_mean = WEIGHTS @ means
        centered = means - expected_mean
        expected_cov = variance * np.eye(dimension) + (centered.T * WEIGHTS) @ centered
        mean_error = np.max(np.abs(points.mean(0) - expected_mean))
        covariance_error = np.max(np.abs(np.cov(points, rowvar=False) - expected_cov))
        ks = max(float(kstest(points[:, j], lambda z: cdf_coordinate(z, time, j)).statistic)
                 for j in range(dimension))
        values.append((float(time), float(ks), float(mean_error), float(covariance_error)))
    return values


observations = {}
for dimension in (1, 2):
    # Se parte de la marginal terminal exacta, no de una normal estándar aproximada.
    start = sample_marginal(1., 512, dimension, 1910 + dimension)
    sde = reverse_euler(start, 300, 1., 1920 + dimension)
    pc = reverse_euler(start, 300, 1., 1930 + dimension, correct=True)
    ode, nfe = probability_flow(start)
    observations[dimension] = {'sde': sde, 'pc': pc, 'ode': ode, 'nfe': nfe}
    for name, states in (('EDE', sde), ('predictor-corrector', pc), ('EDO RK45', ode)):
        checks = diagnostics(states, dimension)
        print(f'{dimension}D {name}: KS máx por coordenada en t=1,.5,0 '
              f'{[round(row[1], 4) for row in checks]}; error máximo de media '
              f'{max(row[2] for row in checks):.4f}; covarianza {max(row[3] for row in checks):.4f}.')
    print(f'{dimension}D RK45 NFE={nfe}; EDE 300 pasos, PC 300 predictores + 300 correctores.')
print('KS es marginal por coordenada; tamaños finitos y discretización no prueban igualdad de distribuciones.')
