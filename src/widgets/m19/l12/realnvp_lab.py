"""RealNVP 2D desde cero. Los parámetros se reproducen con la semilla indicada."""
import numpy as np

SEED = 1221
HIDDEN = 16
LAYERS = 6
STEPS = 1700
BATCH = 128
LEARNING_RATE = 0.008
NOISE = 0.06
SCALE_BOUND = 1.0


def moons(n, seed):
    rng = np.random.default_rng(seed)
    angle = rng.uniform(0.0, np.pi, n)
    half = rng.integers(0, 2, n)
    c, s = np.cos(angle), np.sin(angle)
    x = np.column_stack((np.where(half == 0, c, 1 - c),
                         np.where(half == 0, s, 0.5 - s)))
    return x + rng.normal(0, NOISE, x.shape)


def init_layers():
    rng = np.random.default_rng(SEED)
    return [{'axis': i % 2, 'w1': rng.normal(0, 0.4, HIDDEN),
             'b1': rng.normal(0, 0.1, HIDDEN),
             'w2': rng.normal(0, 0.03, (HIDDEN, 2)),
             'b2': np.zeros(2)} for i in range(LAYERS)]


def conditioner(a, layer):
    hidden = np.tanh(a[:, None] * layer['w1'] + layer['b1'])
    raw = hidden @ layer['w2'] + layer['b2']
    return hidden, raw, SCALE_BOUND * np.tanh(raw[:, 0]), raw[:, 1]


def to_base(x, layers, cache=False):
    state = np.asarray(x, dtype=np.float64).copy()
    log_det_inverse = np.zeros(len(state))
    saved = []
    for layer in layers:
        a_idx = layer['axis']
        b_idx = 1 - a_idx
        a, b = state[:, a_idx].copy(), state[:, b_idx].copy()
        hidden, raw, s, t = conditioner(a, layer)
        u = (b - t) * np.exp(-s)
        state[:, b_idx] = u
        log_det_inverse -= s
        if cache:
            saved.append((a, u, hidden, raw, s))
    return state, log_det_inverse, saved


def from_base(z, layers):
    state = np.asarray(z, dtype=np.float64).copy()
    log_det_forward = np.zeros(len(state))
    for layer in reversed(layers):
        a_idx = layer['axis']
        b_idx = 1 - a_idx
        _, _, s, t = conditioner(state[:, a_idx], layer)
        state[:, b_idx] = state[:, b_idx] * np.exp(s) + t
        log_det_forward += s
    return state, log_det_forward


def nll(x, layers):
    z, logdet, _ = to_base(x, layers)
    return float(np.mean(0.5 * np.sum(z * z, axis=1) + np.log(2 * np.pi) - logdet))


def loss_and_grad(x, layers):
    z, logdet, saved = to_base(x, layers, cache=True)
    n = len(x)
    loss = float(np.mean(0.5 * np.sum(z * z, axis=1) + np.log(2 * np.pi) - logdet))
    upstream = z / n
    gradients = [None] * len(layers)
    for i in range(len(layers) - 1, -1, -1):
        layer = layers[i]
        a, u, hidden, raw, s = saved[i]
        a_idx, b_idx = layer['axis'], 1 - layer['axis']
        g_u = upstream[:, b_idx]
        g_b = g_u * np.exp(-s)
        g_s = 1 / n - g_u * u
        g_raw = np.column_stack((g_s * SCALE_BOUND * (1 - np.tanh(raw[:, 0]) ** 2), -g_b))
        gradients[i] = {'w2': hidden.T @ g_raw, 'b2': g_raw.sum(axis=0)}
        g_hidden = (g_raw @ layer['w2'].T) * (1 - hidden ** 2)
        gradients[i]['w1'] = (a[:, None] * g_hidden).sum(axis=0)
        gradients[i]['b1'] = g_hidden.sum(axis=0)
        previous = np.empty_like(upstream)
        previous[:, a_idx] = upstream[:, a_idx] + g_hidden @ layer['w1']
        previous[:, b_idx] = g_b
        upstream = previous
    return loss, gradients


def check_gradients(layers, x):
    # Cada parámetro de ambas máscaras se coteja con diferencias centrales.
    _, grads = loss_and_grad(x, layers)
    epsilon, largest = 1e-5, 0.0
    for layer, grad in zip(layers, grads):
        for key in ('w1', 'b1', 'w2', 'b2'):
            for index in np.ndindex(layer[key].shape):
                original = layer[key][index]
                layer[key][index] = original + epsilon
                plus = nll(x, layers)
                layer[key][index] = original - epsilon
                minus = nll(x, layers)
                layer[key][index] = original
                numeric = (plus - minus) / (2 * epsilon)
                largest = max(largest, abs(numeric - grad[key][index]))
    return largest


def check_jacobian(layers, x):
    z, logdet, _ = to_base(x[None], layers)
    back, inverse_logdet = from_base(z, layers)
    epsilon = 1e-5
    jacobian = np.column_stack([(to_base((x + np.eye(2)[i] * epsilon)[None], layers)[0][0] -
                                 to_base((x - np.eye(2)[i] * epsilon)[None], layers)[0][0]) / (2 * epsilon)
                                for i in range(2)])
    return float(np.max(np.abs(back[0] - x))), float(abs(logdet[0] + inverse_logdet[0])), float(abs(np.linalg.slogdet(jacobian)[1] - logdet[0]))


layers = init_layers()
training = moons(2048, 1222)
validation = moons(1024, 1223)
gradient_error = check_gradients(layers, training[:7])
assert gradient_error < 1e-6
before_train, before_val = nll(training, layers), nll(validation, layers)
random = np.random.default_rng(1224)
first = [{key: np.zeros_like(layer[key]) for key in ('w1', 'b1', 'w2', 'b2')} for layer in layers]
second = [{key: np.zeros_like(layer[key]) for key in ('w1', 'b1', 'w2', 'b2')} for layer in layers]
for step in range(1, STEPS + 1):
    indices = random.integers(0, len(training), BATCH)
    _, grads = loss_and_grad(training[indices], layers)
    for layer, grad, m, v in zip(layers, grads, first, second):
        for key in ('w1', 'b1', 'w2', 'b2'):
            m[key] = 0.9 * m[key] + 0.1 * grad[key]
            v[key] = 0.999 * v[key] + 0.001 * grad[key] ** 2
            mhat = m[key] / (1 - 0.9 ** step)
            vhat = v[key] / (1 - 0.999 ** step)
            layer[key] -= LEARNING_RATE * mhat / (np.sqrt(vhat) + 1e-8)

after_train, after_val = nll(training, layers), nll(validation, layers)
inverse_error, logdet_error, jacobian_error = check_jacobian(layers, validation[0])
assert max(inverse_error, logdet_error, jacobian_error) < 1e-6
sample_z = np.random.default_rng(1225).normal(size=(256, 2))
samples, _ = from_base(sample_z, layers)
print(f'NLL train: {before_train:.5f} → {after_train:.5f} nats; validación: {before_val:.5f} → {after_val:.5f} nats')
print(f'Error máximo de gradiente: {gradient_error:.2e}; inversa: {inverse_error:.2e}; logdet: {logdet_error:.2e}; jacobiano: {jacobian_error:.2e}')
EXPORT = {'schema': 1, 'seed': SEED, 'dataset': {'name': 'dos lunas analíticas',
          'noise_std': NOISE, 'train_seed': 1222, 'validation_seed': 1223,
          'normalization': 'ninguna', 'validation_points': validation[:256].tolist()},
          'training': {'steps': STEPS, 'batch': BATCH, 'learning_rate': LEARNING_RATE,
          'scale_bound': SCALE_BOUND, 'train_nll_before': before_train, 'train_nll_after': after_train,
          'validation_nll_before': before_val, 'validation_nll_after': after_val},
          'checks': {'gradient_error': gradient_error, 'inverse_error': inverse_error,
                     'logdet_error': logdet_error, 'jacobian_error': jacobian_error},
          'sample_seed': 1225, 'base_samples': sample_z.tolist(),
          'samples': samples.tolist(),
          'layers': [{'axis': layer['axis'], 'w1': layer['w1'].tolist(), 'b1': layer['b1'].tolist(),
                      'w2': layer['w2'].tolist(), 'b2': layer['b2'].tolist()} for layer in layers]}
