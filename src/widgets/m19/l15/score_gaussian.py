"""Score matching sobre una gaussiana suavizada, con NumPy y semillas fijas."""
import numpy as np

DIM = 3
SIGMA = 0.5
MEAN = np.array([0.6, -0.7, 0.25])
COV = np.array([[1.2, 0.35, 0.1], [0.35, 0.9, 0.15], [0.1, 0.15, 0.7]])
assert np.linalg.eigvalsh(COV).min() > 0
SMOOTH_COV = COV + SIGMA ** 2 * np.eye(DIM)
TRUE_A = -np.linalg.inv(SMOOTH_COV)
TRUE_B = -TRUE_A @ MEAN


def score_linear(x, A, b):
    return x @ A.T + b


def implicit_linear(y):
    # Minimiza E[||Ay+b||²/2 + tr(A)] con divisor N, no N−1.
    mean = y.mean(axis=0)
    centered = y - mean
    covariance = centered.T @ centered / len(y)
    A = -np.linalg.inv(covariance)
    return A, -A @ mean


def projection_features(y, v):
    return np.concatenate(((v[:, :, None] * y[:, None, :]).reshape(len(y), -1), v), axis=1)


def trace_features(v):
    return np.concatenate(((v[:, :, None] * v[:, None, :]).reshape(len(v), -1),
                           np.zeros_like(v)), axis=1)


def sliced_linear(y, v):
    # E_v[vvᵀ]=I: el cuadrado proyectado estima ||s||² y vᵀAv estima tr(A).
    features = projection_features(y, v)
    quadratic = features.T @ features / len(y)
    linear = trace_features(v).mean(axis=0)
    theta = np.linalg.solve(quadratic, -linear)
    return theta[:DIM * DIM].reshape(DIM, DIM), theta[DIM * DIM:]


def denoising_linear(y, x, sigma):
    conditional_score = (x - y) / sigma ** 2
    design = np.column_stack((y, np.ones(len(y))))
    coefficient = np.linalg.solve(design.T @ design, design.T @ conditional_score)
    return coefficient[:DIM].T, coefficient[DIM]


def fisher_error(x, A, b):
    delta = score_linear(x, A, b) - score_linear(x, TRUE_A, TRUE_B)
    return float(np.mean(np.sum(delta ** 2, axis=1)))


rng = np.random.default_rng(1501)
x_train = rng.multivariate_normal(MEAN, COV, 4096)
noise = rng.normal(size=x_train.shape)
y_train = x_train + SIGMA * noise
v_train = 2 * rng.integers(0, 2, size=y_train.shape) - 1
rng_test = np.random.default_rng(1502)
x_test = rng_test.multivariate_normal(MEAN, COV, 2048)
y_test = x_test + SIGMA * rng_test.normal(size=x_test.shape)

implicit_A, implicit_b = implicit_linear(y_train)
sliced_A, sliced_b = sliced_linear(y_train, v_train)
dsm_A, dsm_b = denoising_linear(y_train, x_train, SIGMA)

# La solución exacta del objetivo implícito cumple las ecuaciones normales.
mean_y = y_train.mean(axis=0)
cov_y = (y_train - mean_y).T @ (y_train - mean_y) / len(y_train)
assert np.allclose(implicit_A @ cov_y, -np.eye(DIM), atol=1e-10, rtol=0)
assert np.allclose(implicit_b, -implicit_A @ mean_y, atol=1e-10, rtol=0)
features = projection_features(y_train, v_train)
sliced_theta = np.concatenate((sliced_A.reshape(-1), sliced_b))
sliced_gradient = features.T @ (features @ sliced_theta) / len(y_train) + trace_features(v_train).mean(axis=0)
assert np.max(np.abs(sliced_gradient)) < 1e-9
design = np.column_stack((y_train, np.ones(len(y_train))))
dsm_target = (x_train - y_train) / SIGMA ** 2
dsm_coefficient = np.vstack((dsm_A.T, dsm_b))
dsm_gradient = design.T @ (design @ dsm_coefficient - dsm_target) / len(y_train)
assert np.max(np.abs(dsm_gradient)) < 1e-9

# Comprueba el score gaussiano por diferencias centrales de log p, sin usar Z.
point = y_test[0]
precision = np.linalg.inv(SMOOTH_COV)
def log_density_unnormalized(z):
    difference = z - MEAN
    return -0.5 * difference @ precision @ difference
eps = 1e-5
numeric = np.array([(log_density_unnormalized(point + np.eye(DIM)[i] * eps) -
                     log_density_unnormalized(point - np.eye(DIM)[i] * eps)) / (2 * eps)
                    for i in range(DIM)])
gradient_error = float(np.max(np.abs(numeric - score_linear(point[None], TRUE_A, TRUE_B)[0])))
assert gradient_error < 1e-8

for name, A, b in (('implícito', implicit_A, implicit_b), ('sliced', sliced_A, sliced_b),
                   ('denoising', dsm_A, dsm_b)):
    print(f'Gaussiana {name}: error cuadrático total de score en test = {fisher_error(y_test, A, b):.6f}')
print(f'Score verdadero gaussiano frente a diferencias finitas: {gradient_error:.2e}')
