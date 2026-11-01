"""Red condicionada y gradientes de DSM ponderado, desde cero."""
import numpy as np

SIGMAS = np.geomspace(1.2, 0.18, 5)
CENTERS = np.array([[2., 0.], [0., 2.], [-2., 0.], [0., -2.]])
DATA_STD = 0.18


def dataset(seed, n):
    rng = np.random.default_rng(seed)
    labels = rng.integers(len(CENTERS), size=n)
    return CENTERS[labels] + DATA_STD * rng.normal(size=(n, 2))


def initialize(seed, width=24):
    rng = np.random.default_rng(seed)
    return [rng.normal(size=(3, width)) / np.sqrt(3), np.zeros(width),
            rng.normal(size=(width, 2)) / np.sqrt(width), np.zeros(2)]


def predict(params, x, sigma):
    # La salida representa σ sθ(x,σ), para estabilizar el objetivo ponderado.
    sigma = np.broadcast_to(np.asarray(sigma), (len(x),))
    inputs = np.column_stack((x, np.log(sigma)))
    hidden = np.tanh(inputs @ params[0] + params[1])
    return hidden @ params[2] + params[3], inputs, hidden


def loss_grad(params, clean, sigma, epsilon):
    sigma = np.broadcast_to(np.asarray(sigma), (len(clean),))
    predicted, inputs, hidden = predict(params, clean + sigma[:, None] * epsilon, sigma)
    residual = predicted + epsilon
    loss = 0.5 * np.mean(np.sum(residual ** 2, axis=1))
    delta = residual / len(clean)
    grad2 = hidden.T @ delta
    db2 = delta.sum(axis=0)
    delta_hidden = (delta @ params[2].T) * (1 - hidden ** 2)
    return loss, [inputs.T @ delta_hidden, delta_hidden.sum(axis=0), grad2, db2]


def score(params, x, sigma):
    return predict(params, x, sigma)[0] / sigma


def true_score(x, sigma):
    variance = DATA_STD ** 2 + sigma ** 2
    delta = CENTERS[None, :, :] - x[:, None, :]
    logits = -np.sum(delta ** 2, axis=2) / (2 * variance)
    weights = np.exp(logits - logits.max(axis=1, keepdims=True))
    weights /= weights.sum(axis=1, keepdims=True)
    return np.sum(weights[:, :, None] * delta, axis=1) / variance


# Todas las matrices y sesgos se contrastan con diferencias finitas.
test_rng = np.random.default_rng(1601)
test_params = initialize(1602, 5)
test_x = dataset(1603, 9)
test_sigmas = test_rng.choice(SIGMAS, size=len(test_x))
test_noise = test_rng.normal(size=test_x.shape)
_, analytical = loss_grad(test_params, test_x, test_sigmas, test_noise)
largest_error = 0.
for parameter, gradient in zip(test_params, analytical):
    for index in np.ndindex(parameter.shape):
        original = parameter[index]
        parameter[index] = original + 1e-5
        plus = loss_grad(test_params, test_x, test_sigmas, test_noise)[0]
        parameter[index] = original - 1e-5
        minus = loss_grad(test_params, test_x, test_sigmas, test_noise)[0]
        parameter[index] = original
        largest_error = max(largest_error, abs((plus - minus) / 2e-5 - gradient[index]))
assert largest_error < 1e-8
# En las entradas fijas, cambiar σ debe cambiar la salida escalada de la red.
assert np.max(np.abs(predict(test_params, test_x, SIGMAS[0])[0] -
                     predict(test_params, test_x, SIGMAS[-1])[0])) > 1e-6
print(f'Error máximo de gradiente: {largest_error:.2e}; la condición σ cambia la salida.')
