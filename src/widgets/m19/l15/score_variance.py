"""Varianza de sondas con datos fijos y coste medido de tres objetivos."""
import time

fixed_y = y_train[:256]
fixed_x = x_train[:256]
theta = np.concatenate((TRUE_A.reshape(-1), TRUE_B))


def one_projected_gradient(y, probe, theta):
    features = projection_features(y, probe)
    return features.T @ (features @ theta) / len(y) + trace_features(probe).mean(axis=0)


probe_rng = np.random.default_rng(1503)
projection_variances = {}
for count in (1, 4, 16):
    estimates = []
    for _ in range(50):
        gradients = []
        for _ in range(count):
            probe = 2 * probe_rng.integers(0, 2, size=fixed_y.shape) - 1
            gradients.append(one_projected_gradient(fixed_y, probe, theta))
        estimates.append(np.mean(gradients, axis=0))
    estimates = np.asarray(estimates)
    variance = float(np.mean(np.sum((estimates - estimates.mean(axis=0)) ** 2, axis=1)))
    projection_variances[count] = variance
    print(f'{count} proyección(es): suma de varianzas de gradiente = {variance:.6f} (50 réplicas)')

# Comparamos además los tres gradientes sobre los mismos datos originales.
# En cada réplica se regenera el ruido; sliced usa una sonda independiente.
method_rng = np.random.default_rng(1504)
method_gradients = {'implícito': [], 'sliced': [], 'denoising': []}
for _ in range(50):
    eps = method_rng.normal(size=fixed_x.shape)
    noisy = fixed_x + SIGMA * eps
    probe = 2 * method_rng.integers(0, 2, size=fixed_x.shape) - 1
    score = score_linear(noisy, TRUE_A, TRUE_B)
    implicit_A_grad = score.T @ noisy / len(noisy) + np.eye(DIM)
    method_gradients['implícito'].append(np.concatenate((implicit_A_grad.reshape(-1), score.mean(axis=0))))
    method_gradients['sliced'].append(one_projected_gradient(noisy, probe, theta))
    error = score + eps / SIGMA
    dsm_A_grad = error.T @ noisy / len(noisy)
    method_gradients['denoising'].append(np.concatenate((dsm_A_grad.reshape(-1), error.mean(axis=0))))
for name, values in method_gradients.items():
    values = np.asarray(values)
    variance = float(np.mean(np.sum((values - values.mean(axis=0)) ** 2, axis=1)))
    print(f'{name}: suma de varianzas de gradiente con ruido nuevo = {variance:.6f} (50 réplicas)')

# Tiempo de evaluación del objetivo para este modelo y este lote. No incluye
# entrenamiento ni construcción de sondas; son tiempos variables de esta máquina.
probe = 2 * probe_rng.integers(0, 2, size=fixed_y.shape) - 1
conditional = (fixed_x - fixed_y) / SIGMA ** 2

def implicit_value():
    score = score_linear(fixed_y, TRUE_A, TRUE_B)
    return np.mean(0.5 * np.sum(score ** 2, axis=1)) + np.trace(TRUE_A)

def sliced_value():
    score = score_linear(fixed_y, TRUE_A, TRUE_B)
    projected = np.sum(probe * score, axis=1)
    trace_estimate = np.sum((probe @ TRUE_A.T) * probe, axis=1)
    return np.mean(0.5 * projected ** 2 + trace_estimate)

def denoising_value():
    error = score_linear(fixed_y, TRUE_A, TRUE_B) - conditional
    return np.mean(0.5 * np.sum(error ** 2, axis=1))

timings = {}
for name, fn in (('implícito', implicit_value), ('sliced', sliced_value), ('denoising', denoising_value)):
    begin = time.perf_counter()
    for _ in range(150):
        fn()
    timings[name] = time.perf_counter() - begin
    print(f'{name}: {timings[name]:.4f} s para 150 evaluaciones del objetivo en este lote')
print('La comparación de tiempos corresponde a esta ejecución y a una traza lineal analítica; no generaliza a redes.')
