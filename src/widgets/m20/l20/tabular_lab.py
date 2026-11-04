"""DPO tabular con etiquetas Bradley-Terry probabilísticas y dos prompts."""
import math
import numpy as np

np.set_printoptions(precision=8, suppress=True)
beta = 0.7
reference = np.array([[.5, .3, .2], [.2, .5, .3]])
rewards = np.array([[1., .4, -.2], [-.2, .3, .8]])
pairs = [(0, 1), (0, 2), (1, 2)]

def softmax(logits):
    exp = np.exp(logits - np.max(logits, axis=-1, keepdims=True))
    return exp / exp.sum(axis=-1, keepdims=True)

def sigmoid(x):
    return 1 / (1 + np.exp(-x))

def loss_grad(logits):
    # Cada par aparece en ambos órdenes, ponderados por su probabilidad verdadera.
    implicit = beta * (np.log(softmax(logits)) - np.log(reference))
    result = 0.
    grad = np.zeros_like(logits)
    for x in range(len(logits)):
        for i, j in pairs:
            true_p = sigmoid(rewards[x, i] - rewards[x, j])
            margin = implicit[x, i] - implicit[x, j]
            result += true_p * np.logaddexp(0, -margin) + (1 - true_p) * np.logaddexp(0, margin)
            derivative = beta * (sigmoid(margin) - true_p)
            grad[x, i] += derivative
            grad[x, j] -= derivative
    count = len(logits) * len(pairs)
    return result / count, grad / count

def displacement(beta, count=60, rate=.2):
    theta = 1.
    result = []
    for step in range(count + 1):
        p = softmax(np.array([0., theta, 2 * theta]))
        margin = beta * (theta - 1.)
        result.append((step, theta, np.log(p[1]), np.log(p[0]), p[2], margin))
        theta += rate * beta * sigmoid(-margin)
    return np.array(result)

optimal = softmax(np.log(reference) + rewards / beta)
logits = np.log(reference).copy()
loss0, analytical = loss_grad(logits)
eps = 1e-5
numerical = np.zeros_like(logits)
for x in range(logits.shape[0]):
    for i in range(logits.shape[1]):
        offset = np.zeros_like(logits); offset[x, i] = eps
        numerical[x, i] = (loss_grad(logits + offset)[0] - loss_grad(logits - offset)[0]) / (2 * eps)
gradient_error = np.max(np.abs(analytical - numerical))
assert gradient_error < 1e-9
for _ in range(5000):
    loss, grad = loss_grad(logits)
    logits -= .5 * grad
fitted = softmax(logits)
max_error = np.max(np.abs(fitted - optimal))
assert max_error < 1e-5
for x in range(len(logits)):
    implicit = beta * (np.log(optimal[x]) - np.log(reference[x]))
    for i, j in pairs:
        assert abs((implicit[i] - implicit[j]) - (rewards[x, i] - rewards[x, j])) < 1e-12
trace = displacement(beta)
assert np.all(np.diff(trace[:, 2]) < 0) and np.all(np.diff(trace[:, 3]) < 0)
assert np.all(np.diff(trace[:, 5]) > 0) and np.all(np.diff(trace[:, 4]) > 0)
exercise_margin = .1 * (2 - (-1))
print('Pérdida inicial:', loss0)
print('Gradiente: error máximo frente a diferencias finitas:', gradient_error)
print('Óptimo Gibbs por prompt:', optimal)
print('Política ajustada:', fitted)
print('Error máximo respecto al óptimo:', max_error)
print('Desplazamiento (paso, θ, log elegida, log rechazada, p otra, margen):')
print('  inicio:', trace[0]); print('  final:', trace[-1])
print('Ejercicio: margen, pérdida y peso:', exercise_margin, np.logaddexp(0, -exercise_margin), sigmoid(-exercise_margin))
print('Los pares ponderados representan expectativas Bradley-Terry exactas, no observaciones humanas.')
