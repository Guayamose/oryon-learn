"""Tres objetivos para una mezcla cuyo score verdadero es conocido."""
MIX_A = 1.5
BASE_STD = 0.6
MIX_SIGMA = 0.5
MIX_VAR = BASE_STD ** 2 + MIX_SIGMA ** 2
MIX_K = MIX_A / MIX_VAR


def mixture_sample(n, seed):
    random = np.random.default_rng(seed)
    means = MIX_A * (2 * random.integers(0, 2, size=n) - 1)
    x = BASE_STD * random.normal(size=(n, 2))
    x[:, 0] += means
    return x


def mixture_score(y, variance):
    return np.column_stack(((-y[:, 0] + MIX_A * np.tanh(MIX_A * y[:, 0] / variance)) / variance,
                            -y[:, 1] / variance))


def mixture_log_density(y, variance):
    # Constante incluida para claridad; logaddexp evita pérdida de precisión.
    left = -((y[:, 0] + MIX_A) ** 2 + y[:, 1] ** 2) / (2 * variance)
    right = -((y[:, 0] - MIX_A) ** 2 + y[:, 1] ** 2) / (2 * variance)
    return np.logaddexp(left, right) - np.log(2) - np.log(2 * np.pi * variance)


def mixture_features(y):
    tangent = np.tanh(MIX_K * y[:, 0])
    zeros = np.zeros(len(y))
    horizontal = np.column_stack((y[:, 0], tangent, zeros))
    vertical = np.column_stack((zeros, zeros, y[:, 1]))
    divergence = np.column_stack((np.ones(len(y)), MIX_K * (1 - tangent ** 2), np.ones(len(y))))
    return horizontal, vertical, divergence


def mixture_model(y, beta):
    horizontal, vertical, _ = mixture_features(y)
    return np.column_stack((horizontal @ beta, vertical @ beta))


mix_train_x = mixture_sample(4096, 1510)
mix_rng = np.random.default_rng(1511)
mix_train_y = mix_train_x + MIX_SIGMA * mix_rng.normal(size=mix_train_x.shape)
mix_v = 2 * mix_rng.integers(0, 2, size=mix_train_x.shape) - 1
mix_test_x = mixture_sample(2048, 1512)
mix_test_y = mix_test_x + MIX_SIGMA * np.random.default_rng(1513).normal(size=mix_test_x.shape)
h, v, div = mixture_features(mix_train_y)
gram = (h.T @ h + v.T @ v) / len(h)
beta_implicit = np.linalg.solve(gram, -div.mean(axis=0))
projected = mix_v[:, :1] * h + mix_v[:, 1:] * v
projected_div = div * np.column_stack((mix_v[:, 0] ** 2, mix_v[:, 0] ** 2, mix_v[:, 1] ** 2))
beta_sliced = np.linalg.solve(projected.T @ projected / len(h), -projected_div.mean(axis=0))
conditional_score = (mix_train_x - mix_train_y) / MIX_SIGMA ** 2
beta_dsm = np.linalg.solve(gram, (h.T @ conditional_score[:, 0] + v.T @ conditional_score[:, 1]) / len(h))
beta_true = np.array([-1 / MIX_VAR, MIX_A / MIX_VAR, -1 / MIX_VAR])
assert np.allclose(mixture_model(mix_test_y, beta_true), mixture_score(mix_test_y, MIX_VAR), atol=1e-12, rtol=0)

point = mix_test_y[:1]
finite = np.column_stack([(mixture_log_density(point + np.eye(2)[i] * 1e-5, MIX_VAR) -
                            mixture_log_density(point - np.eye(2)[i] * 1e-5, MIX_VAR)) / 2e-5
                           for i in range(2)])
mixture_gradient_error = float(np.max(np.abs(finite - mixture_score(point, MIX_VAR))))
assert mixture_gradient_error < 1e-8
divergence_numeric = sum((mixture_model(point + np.eye(2)[i] * 1e-5, beta_true)[0, i] -
                          mixture_model(point - np.eye(2)[i] * 1e-5, beta_true)[0, i]) / 2e-5
                         for i in range(2))
assert abs(divergence_numeric - (mixture_features(point)[2] @ beta_true)[0]) < 1e-8
true_test = mixture_score(mix_test_y, MIX_VAR)
for name, beta in (('implícito', beta_implicit), ('sliced', beta_sliced), ('denoising', beta_dsm)):
    error = float(np.mean(np.sum((mixture_model(mix_test_y, beta) - true_test) ** 2, axis=1)))
    print(f'Mezcla {name}: error cuadrático total de score en test = {error:.6f}')
print(f'Score verdadero de la mezcla frente a diferencias finitas: {mixture_gradient_error:.2e}')

# El mismo conjunto de puntos y ruido para ilustrar el compromiso de dos σ.
eps = np.random.default_rng(1514).normal(size=mix_test_x.shape)
for sigma in (0.15, 0.6):
    y = mix_test_x + sigma * eps
    conditional = -eps / sigma
    smooth = mixture_score(y, BASE_STD ** 2 + sigma ** 2)
    raw = mixture_score(y, BASE_STD ** 2)
    target_energy = float(np.mean(np.sum(conditional ** 2, axis=1)))
    smoothing_difference = float(np.mean(np.sum((smooth - raw) ** 2, axis=1)))
    print(f'σ={sigma:.2f}: E empírica ||score condicional||²={target_energy:.4f}; '
          f'diferencia cuadrática score suavizado/original={smoothing_difference:.4f}')
print('Los coeficientes del modelo usan los parámetros de esta mezcla conocida; en datos reales no se conocen.')
