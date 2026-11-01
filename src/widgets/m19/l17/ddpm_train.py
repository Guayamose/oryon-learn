"""Ajuste de ε mediante Adam y evaluación reservada por tiempo."""
train = spiral(1720, 4096)
test = spiral(1721, 2048)
params = initialize(1722)
train_rng = np.random.default_rng(1723)
adam_m = [np.zeros_like(p) for p in params]
adam_v = [np.zeros_like(p) for p in params]
curve = []
N_UPDATES = 1800
BATCH = 128
for step in range(1, N_UPDATES + 1):
    x0 = train[train_rng.integers(len(train), size=BATCH)]
    t = train_rng.integers(1, T + 1, size=BATCH)
    noise = train_rng.normal(size=x0.shape)
    loss, gradients = loss_grad(params, x0, t, noise)
    for j in range(len(params)):
        adam_m[j] = 0.9 * adam_m[j] + 0.1 * gradients[j]
        adam_v[j] = 0.999 * adam_v[j] + 0.001 * gradients[j] ** 2
        first = adam_m[j] / (1 - 0.9 ** step)
        second = adam_v[j] / (1 - 0.999 ** step)
        params[j] -= 0.002 * first / (np.sqrt(second) + 1e-8)
    if step % 100 == 0:
        curve.append([step, float(loss)])
eval_rng = np.random.default_rng(1724)
eval_noise = eval_rng.normal(size=(T, len(test), 2))
error_by_t = []
for t in range(1, T + 1):
    noise = eval_noise[t - 1]
    xt = q_sample(test, t, noise)
    error_by_t.append(float(np.mean(np.sum((predict(params, xt, t)[0] - noise) ** 2, axis=1))))
print(f'Train={len(train)}, test={len(test)}, pasos={N_UPDATES}, lote={BATCH}.')
print(f'Pérdida primer/último lote guardado: {curve[0][1]:.5f}/{curve[-1][1]:.5f}.')
print(f'Error total ε test t=1,50,100: {error_by_t[0]:.5f}, {error_by_t[49]:.5f}, {error_by_t[99]:.5f}.')
