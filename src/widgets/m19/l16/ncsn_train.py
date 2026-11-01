"""Dos ajustes con el mismo presupuesto y evaluación reservada."""
train = dataset(1610, 2048)
held_out = dataset(1611, 2048)
UPDATES = 500
BATCH = 96


def fit(levels):
    params = initialize(1612)
    rng = np.random.default_rng(1613)
    first = [np.zeros_like(p) for p in params]
    second = [np.zeros_like(p) for p in params]
    for step in range(1, UPDATES + 1):
        clean = train[rng.integers(len(train), size=BATCH)]
        sigma = rng.choice(levels, size=BATCH)
        epsilon = rng.normal(size=clean.shape)
        loss, gradients = loss_grad(params, clean, sigma, epsilon)
        for j in range(len(params)):
            first[j] = .9 * first[j] + .1 * gradients[j]
            second[j] = .999 * second[j] + .001 * gradients[j] ** 2
            m = first[j] / (1 - .9 ** step)
            v = second[j] / (1 - .999 ** step)
            params[j] -= .003 * m / (np.sqrt(v) + 1e-8)
    return params, loss


multi, multi_loss = fit(SIGMAS)
single, single_loss = fit(SIGMAS[-1:])
condition_change = np.max(np.abs(predict(multi, held_out[:64], SIGMAS[0])[0] -
                                 predict(multi, held_out[:64], SIGMAS[-1])[0]))
assert condition_change > 1e-6
print(f'Presupuesto por red: {UPDATES} actualizaciones, lote {BATCH}; train={len(train)}, test={len(held_out)}.')
print(f'Última pérdida de lote: multinivel={multi_loss:.4f}, nivel único={single_loss:.4f}.')
print(f'Cambio máximo en σ·score al variar σ con x fijo, red entrenada: {condition_change:.4f}')
eval_rng = np.random.default_rng(1614)
for sigma in (SIGMAS[0], SIGMAS[-1]):
    evaluation = held_out + sigma * eval_rng.normal(size=held_out.shape)
    reference = true_score(evaluation, sigma)
    error_multi = np.mean(np.sum((score(multi, evaluation, sigma) - reference) ** 2, axis=1))
    print(f'σ={sigma:.3f}, error cuadrático total de score en test multinivel={error_multi:.4f}')
    if sigma == SIGMAS[-1]:
        error_single = np.mean(np.sum((score(single, evaluation, sigma) - reference) ** 2, axis=1))
        print(f'σ mínimo, error de score en test nivel único={error_single:.4f}')
