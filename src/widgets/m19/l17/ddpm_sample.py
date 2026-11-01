"""Sampler ancestral, con dos varianzas y estados conservados."""


def generate(params, variance_kind, initial, seed):
    if variance_kind not in ('beta', 'posterior'):
        raise ValueError('Varianza no reconocida')
    rng = np.random.default_rng(seed)
    x = initial.copy()
    states = [x.copy()]
    estimates = []
    for t in range(T, 0, -1):
        predicted_noise = predict(params, x, t)[0]
        x0_pred = (x - np.sqrt(1 - abar[t]) * predicted_noise) / np.sqrt(abar[t])
        mean, post_var = posterior(x0_pred, x, t)
        estimates.append(x0_pred.copy())
        variance = beta[t] if variance_kind == 'beta' else post_var
        if t > 1:
            x = mean + np.sqrt(variance) * rng.normal(size=x.shape)
        else:
            x = mean
        states.append(x.copy())
    return x, np.stack(states), np.stack(estimates)


initial = np.random.default_rng(1730).normal(size=(64, 2))
sample_beta, trajectory_beta, estimate_beta = generate(params, 'beta', initial, 1731)
sample_post, trajectory_post, estimate_post = generate(params, 'posterior', initial, 1731)
assert np.allclose(trajectory_beta[0], initial) and np.allclose(trajectory_post[0], initial)
assert np.isfinite(trajectory_beta).all() and np.isfinite(trajectory_post).all()


def nearest_distance(points, reference):
    delta = points[:, None, :] - reference[None, :, :]
    return float(np.sqrt(np.sum(delta ** 2, axis=2)).min(axis=1).mean())


print(f'Sampler: {T} evaluaciones por partícula; 64 muestras por variante, sin recorte de x₀.')
print(f'Distancia media al vecino de test: β={nearest_distance(sample_beta, test):.5f}; '
      f'β̃={nearest_distance(sample_post, test):.5f}.')
print('La proximidad al vecino no mide diversidad ni garantiza calidad generativa.')
