"""MLP de ruido y backward manual para L_simple."""


def initialize(seed, width=32):
    rng = np.random.default_rng(seed)
    return [rng.normal(size=(4, width)) / np.sqrt(4), np.zeros(width),
            rng.normal(size=(width, width)) / np.sqrt(width), np.zeros(width),
            rng.normal(size=(width, 2)) / np.sqrt(width), np.zeros(2)]


def predict(params, x, t):
    t = np.broadcast_to(np.asarray(t), (len(x),))
    phase = np.pi * t / T
    inp = np.column_stack((x, np.sin(phase), np.cos(phase)))
    h1 = np.tanh(inp @ params[0] + params[1])
    h2 = np.tanh(h1 @ params[2] + params[3])
    return h2 @ params[4] + params[5], inp, h1, h2


def loss_grad(params, x0, t, noise):
    xt = q_sample(x0, t, noise)
    pred, inp, h1, h2 = predict(params, xt, t)
    residual = pred - noise
    loss = 0.5 * np.mean(np.sum(residual ** 2, axis=1))
    d2 = residual / len(x0)
    d1 = (d2 @ params[4].T) * (1 - h2 ** 2)
    d0 = (d1 @ params[2].T) * (1 - h1 ** 2)
    grads = [inp.T @ d0, d0.sum(axis=0), h1.T @ d1, d1.sum(axis=0),
             h2.T @ d2, d2.sum(axis=0)]
    return loss, grads


# Gradientes de todos los parámetros en una red pequeña, ruido fijo.
grad_rng = np.random.default_rng(1710)
probe_params = initialize(1711, width=5)
probe_data = spiral(1712, 8)
probe_t = grad_rng.integers(1, T + 1, len(probe_data))
probe_noise = grad_rng.normal(size=probe_data.shape)
_, analytic = loss_grad(probe_params, probe_data, probe_t, probe_noise)
grad_error = 0.
for param, gradient in zip(probe_params, analytic):
    for index in np.ndindex(param.shape):
        old = param[index]
        param[index] = old + 1e-5
        plus = loss_grad(probe_params, probe_data, probe_t, probe_noise)[0]
        param[index] = old - 1e-5
        minus = loss_grad(probe_params, probe_data, probe_t, probe_noise)[0]
        param[index] = old
        grad_error = max(grad_error, abs((plus - minus) / 2e-5 - gradient[index]))
assert grad_error < 1e-8
assert np.max(np.abs(predict(probe_params, probe_data, 10)[0] -
                     predict(probe_params, probe_data, 90)[0])) > 1e-6
print(f'Máximo error del backward por diferencias finitas: {grad_error:.2e}.')
