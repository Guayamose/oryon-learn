"""Compara sampler guiado con la densidad inclinada y controla el solver."""


def tilted_cdf(t, w, n_grid=12001):
    grid = np.linspace(-10, 10, n_grid)
    log_density = tilted_log_density(grid, t, w)
    density = np.exp(log_density - np.max(log_density))
    cdf = cumulative_trapezoid(density, grid, initial=0)
    mass = cdf[-1]
    cdf /= mass
    mean = np.trapz(grid*density, grid)/mass if hasattr(np, 'trapz') else np.trapezoid(grid*density, grid)/mass
    variance = (np.trapz((grid-mean)**2*density, grid) if hasattr(np, 'trapz') else
                np.trapezoid((grid-mean)**2*density, grid))/mass
    return grid, cdf, float(mean), float(variance)


def draw_guided(t, w, uniforms):
    grid, cdf, _, _ = tilted_cdf(t, w)
    return np.interp(uniforms, cdf, grid)


def guided_ode(initial, w, rtol):
    def velocity(t, x):
        return -.5*beta(t)*(x+guided_score(x,t,w))
    result = solve_ivp(velocity, (1., 0.), initial, rtol=rtol, atol=rtol*.1, method='RK45')
    if not result.success:
        raise RuntimeError(result.message)
    return result.y[:,-1], result.nfev


n = 2048
uniforms = np.random.default_rng(2101).random(n)
dkw = np.sqrt(np.log(2/.01)/(2*n))
summary = []
for w in (0., 1., 3., 7.):
    initial = draw_guided(1., w, uniforms)
    generated, nfe = guided_ode(initial, w, 1e-7)
    refined, nfe_refined = guided_ode(initial, w, 1e-9)
    target_x, target_cdf, target_mean, target_var = tilted_cdf(0., w)
    cdf = lambda x: np.interp(x, target_x, target_cdf, left=0., right=1.)
    ks = float(kstest(refined, cdf).statistic)
    error = float(np.max(np.abs(generated-refined)))
    assert error < 1e-4
    summary.append((w, ks, float(refined.mean()), target_mean, float(refined.var()), target_var))
    print(f'w={w:g}: KS={ks:.5f}, media sampler/inclinada={refined.mean():.5f}/{target_mean:.5f}; '
          f'varianza={refined.var():.5f}/{target_var:.5f}; error solver={error:.2e}; NFE={nfe}/{nfe_refined}.')
print(f'DKW 99% para n={n}: banda {dkw:.5f}; no incluye error de cuadratura ni del solver.')
assert summary[0][1] < dkw
_, fine, _, _ = tilted_cdf(0., 7., 24001)
coarse_x, coarse, _, _ = tilted_cdf(0., 7., 12001)
assert np.max(np.abs(coarse - fine[::2])) < 1e-6
print('CDF en rejillas de 12001/24001 puntos coincide a menos de 1e-6 en los nodos.')
