"""RBM Bernoulli-Bernoulli y métodos exactos para un modelo diminuto."""
import numpy as np


def sigmoid(x):
    return 1 / (1 + np.exp(-np.clip(x, -40, 40)))


def binary_states(d):
    integers = np.arange(2 ** d, dtype=np.uint32)[:, None]
    return ((integers >> np.arange(d, dtype=np.uint32)) & 1).astype(np.float64)


class RBM:
    def __init__(self, visible, hidden, seed=1410):
        rng = np.random.default_rng(seed)
        self.W = rng.normal(0, 0.02, size=(visible, hidden))
        self.visible_bias = np.zeros(visible)
        self.hidden_bias = np.zeros(hidden)

    def hidden_prob(self, v):
        return sigmoid(v @ self.W + self.hidden_bias)

    def visible_prob(self, h):
        return sigmoid(h @ self.W.T + self.visible_bias)

    def gibbs(self, visible, k, rng):
        v = visible.copy()
        for _ in range(k):
            h = (rng.random((len(v), len(self.hidden_bias))) < self.hidden_prob(v)).astype(float)
            v = (rng.random(v.shape) < self.visible_prob(h)).astype(float)
        return v

    def update(self, positive, negative, learning_rate):
        ph, nh = self.hidden_prob(positive), self.hidden_prob(negative)
        self.W += learning_rate * (positive.T @ ph / len(positive) - negative.T @ nh / len(negative))
        self.visible_bias += learning_rate * (positive.mean(axis=0) - negative.mean(axis=0))
        self.hidden_bias += learning_rate * (ph.mean(axis=0) - nh.mean(axis=0))

    def free_energy(self, v):
        return -v @ self.visible_bias - np.logaddexp(0, v @ self.W + self.hidden_bias).sum(axis=1)

    def exact_log_z(self):
        if len(self.visible_bias) > 12:
            raise ValueError('La enumeración está reservada a modelos pequeños')
        return float(np.logaddexp.reduce(-self.free_energy(binary_states(len(self.visible_bias)))))

    def exact_nll(self, v):
        return float(self.free_energy(v).mean() + self.exact_log_z())

    def reconstruction_bce(self, v):
        # Reconstrucción de campo medio, un diagnóstico, no log-verosimilitud.
        p = np.clip(self.visible_prob(self.hidden_prob(v)), 1e-12, 1 - 1e-12)
        return float(-(v * np.log(p) + (1 - v) * np.log1p(-p)).mean())


def train_rbm(train, test, method, epochs, batch_size, learning_rate, init_seed, order_seed, chain_seed):
    if method not in ('CD-1', 'CD-10', 'PCD'):
        raise ValueError('Método no reconocido')
    model = RBM(train.shape[1], 4 if train.shape[1] == 6 else 32, init_seed)
    order = np.random.default_rng(order_seed)
    rng = np.random.default_rng(chain_seed)
    persistent = (rng.random((batch_size, train.shape[1])) < 0.5).astype(float)
    initial = model.exact_nll(test) if train.shape[1] == 6 else model.reconstruction_bce(test)
    trace = [initial]
    for epoch in range(epochs):
        for start in range(0, len(train), batch_size):
            # La permutación se genera una vez al principio de cada época.
            if start == 0:
                permutation = order.permutation(len(train))
            pos = train[permutation[start:start + batch_size]]
            if method == 'PCD':
                persistent = model.gibbs(persistent, 1, rng)
                neg = persistent
            else:
                neg = model.gibbs(pos, 1 if method == 'CD-1' else 10, rng)
            model.update(pos, neg, learning_rate)
        trace.append(model.exact_nll(test) if train.shape[1] == 6 else model.reconstruction_bce(test))
    return model, persistent, trace


# Un modelo de 6 visibles y 4 ocultas admite 2**10 estados conjuntos.
tiny = RBM(6, 4, seed=1401)
tiny.W[:] = np.arange(24).reshape(6, 4) / 100 - 0.12
tiny.visible_bias[:] = np.linspace(-0.2, 0.2, 6)
tiny.hidden_bias[:] = np.linspace(-0.1, 0.1, 4)
v_all, h_all = binary_states(6), binary_states(4)
joint_log = ((v_all @ tiny.W) @ h_all.T + v_all @ tiny.visible_bias[:, None] +
             (h_all @ tiny.hidden_bias)[None, :])
joint_log_z = float(np.logaddexp.reduce(joint_log.flatten()))
assert abs(tiny.exact_log_z() - joint_log_z) < 1e-12
assert np.allclose(np.exp(-tiny.free_energy(v_all) - tiny.exact_log_z()).sum(), 1, atol=1e-12, rtol=0)

# El gradiente exacto de la NLL se contrasta con diferencias finitas.
training_tiny = v_all[[3, 7, 11, 19, 29, 34, 42, 59]]
model_prob = np.exp(-tiny.free_energy(v_all) - tiny.exact_log_z())
ph_data, ph_model = tiny.hidden_prob(training_tiny), tiny.hidden_prob(v_all)
exact_grad = {
    'W': v_all.T @ (model_prob[:, None] * ph_model) - training_tiny.T @ ph_data / len(training_tiny),
    'visible_bias': model_prob @ v_all - training_tiny.mean(axis=0),
    'hidden_bias': model_prob @ ph_model - ph_data.mean(axis=0),
}
largest_error, eps = 0.0, 1e-5
for key, expected in exact_grad.items():
    parameter = getattr(tiny, key)
    for index in np.ndindex(parameter.shape):
        saved = parameter[index]
        parameter[index] = saved + eps
        plus = tiny.exact_nll(training_tiny)
        parameter[index] = saved - eps
        minus = tiny.exact_nll(training_tiny)
        parameter[index] = saved
        largest_error = max(largest_error, abs((plus - minus) / (2 * eps) - expected[index]))
assert largest_error < 1e-8
print(f'RBM 6+4: {2 ** 10} estados conjuntos; Z por dos sumas coincide; error de gradiente {largest_error:.2e}')
