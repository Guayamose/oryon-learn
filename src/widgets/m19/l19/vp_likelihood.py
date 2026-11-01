"""Cambio de variable instantáneo con traza exacta y Hutchinson fijo."""
points = sample_marginal(0., 8, 2, 1940)
rng_trace = np.random.default_rng(1941)
probes = 2 * rng_trace.integers(0, 2, size=(64, len(points), 2)) - 1
n = len(points)


def augmented(t, state):
    x = state[:2*n].reshape(n, 2)
    _, score, jac = mix_fields(x, t)
    vector = -.5 * beta(t) * (x + score)
    trace = np.trace(jac, axis1=1, axis2=2)
    one = np.einsum('ni,nij,nj->n', probes[0], jac, probes[0])
    many = np.einsum('pni,nij,pnj->n', probes, jac, probes) / len(probes)
    # ∫ div f dt se suma a log p_1 para recuperar log p_0.
    return np.concatenate((vector.ravel(), -.5 * beta(t) * (2 + trace),
                           -.5 * beta(t) * (2 + one), -.5 * beta(t) * (2 + many)))


initial_augmented = np.concatenate((points.ravel(), np.zeros(3*n)))
solution = solve_ivp(augmented, (0., 1.), initial_augmented, method='RK45', rtol=1e-7, atol=1e-8)
if not solution.success:
    raise RuntimeError(solution.message)
result = solution.y[:, -1]
terminal = result[:2*n].reshape(n, 2)
terminal_logp = mix_fields(terminal, 1.)[0]
true_logp = mix_fields(points, 0.)[0]
exact_logp = terminal_logp + result[2*n:3*n]
single_logp = terminal_logp + result[3*n:4*n]
multiple_logp = terminal_logp + result[4*n:5*n]
exact_error = np.max(np.abs(exact_logp - true_logp))
single_error = np.mean(np.abs(single_logp - true_logp))
multiple_error = np.mean(np.abs(multiple_logp - true_logp))
assert exact_error < 1e-5
print(f'Log p con divergencia exacta: error absoluto máximo={exact_error:.2e}; RK45 NFE={solution.nfev}.')
print(f'Hutchinson con sondas Rademacher fijas: error absoluto medio 1 sonda={single_error:.6f}, 64 sondas={multiple_error:.6f}.')
print('Los errores de Hutchinson son de esta semilla y estos puntos; más sondas no garantizan mejorar cada realización.')
