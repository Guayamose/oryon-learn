"""Spline racional cuadrático monótono de Durkan et al., implementado con NumPy."""
import numpy as np


def validate(x_knots, y_knots, derivatives):
    x = np.asarray(x_knots, dtype=np.float64)
    y = np.asarray(y_knots, dtype=np.float64)
    d = np.asarray(derivatives, dtype=np.float64)
    if x.ndim != 1 or len(x) < 2 or x.shape != y.shape or x.shape != d.shape:
        raise ValueError('Se necesita un vector de cada tipo por nudo')
    if not all(np.isfinite(v).all() for v in (x, y, d)):
        raise ValueError('Los parámetros deben ser finitos')
    if np.any(np.diff(x) <= 0) or np.any(np.diff(y) <= 0) or np.any(d <= 0):
        raise ValueError('Anchos, alturas y derivadas deben ser positivos')
    if x[0] != y[0] or x[-1] != y[-1] or d[0] != 1 or d[-1] != 1:
        raise ValueError('Los extremos y sus derivadas deben conectar con las colas identidad')
    return x, y, d


def rational_quadratic(values, x_knots, y_knots, derivatives, inverse=False):
    """Devuelve salida y log |derivada|, con colas identidad en ambas direcciones."""
    x_knots, y_knots, derivatives = validate(x_knots, y_knots, derivatives)
    original = np.asarray(values, dtype=np.float64)
    if not np.isfinite(original).all():
        raise ValueError('Las entradas deben ser finitas')
    flat = original.reshape(-1)
    result = flat.copy()
    logdet = np.zeros_like(flat)
    knots = y_knots if inverse else x_knots
    inside = (flat >= knots[0]) & (flat <= knots[-1])
    v = flat[inside]
    if len(v):
        index = np.clip(np.searchsorted(knots, v, side='right') - 1, 0, len(knots) - 2)
        x0, y0 = x_knots[index], y_knots[index]
        width = x_knots[index + 1] - x0
        height = y_knots[index + 1] - y0
        slope = height / width
        d0, d1 = derivatives[index], derivatives[index + 1]
        delta = d0 + d1 - 2 * slope
        if inverse:
            dy = v - y0
            a = dy * delta + height * (slope - d0)
            b = height * d0 - dy * delta
            c = -slope * dy
            discriminant = b * b - 4 * a * c
            tolerance = 1e-12 * np.maximum(1.0, b * b + np.abs(4 * a * c))
            if np.any(discriminant < -tolerance):
                raise FloatingPointError('Discriminante negativo fuera del error numérico')
            denominator = -b - np.sqrt(np.maximum(discriminant, 0))
            if np.any(denominator == 0):
                raise FloatingPointError('Raíz inversa numéricamente indeterminada')
            theta = 2 * c / denominator
            if np.any((theta < -1e-10) | (theta > 1 + 1e-10)):
                raise FloatingPointError('La raíz inversa sale de su intervalo')
            theta = np.clip(theta, 0, 1)
            result[inside] = x0 + width * theta
        else:
            theta = (v - x0) / width
            denominator = slope + delta * theta * (1 - theta)
            numerator = slope * theta ** 2 + d0 * theta * (1 - theta)
            result[inside] = y0 + height * numerator / denominator
        denominator = slope + delta * theta * (1 - theta)
        derivative = (slope ** 2 * (d1 * theta ** 2 + 2 * slope * theta * (1 - theta) +
                      d0 * (1 - theta) ** 2) / denominator ** 2)
        logdet[inside] = (-1 if inverse else 1) * np.log(derivative)
    return result.reshape(original.shape), logdet.reshape(original.shape)


X = np.array([-3.0, -1.0, 1.0, 3.0])
Y = np.array([-3.0, -1.5, 1.4, 3.0])
D = np.array([1.0, 0.7, 1.6, 1.0])

# Identidad y extremos exactos, incluidas las colas.
test_points = np.array([-5, -3, -2, -1, 0, 1, 2, 3, 5], dtype=float)
identity, identity_ld = rational_quadratic(test_points, X, X, np.ones_like(X))
assert np.allclose(identity, test_points, atol=1e-14)
assert np.allclose(identity_ld, 0, atol=1e-14)
mapped_knots, knot_ld = rational_quadratic(X, X, Y, D)
assert np.allclose(mapped_knots, Y, atol=1e-14)
assert np.allclose(np.exp(knot_ld), D, atol=1e-14)
tail, tail_ld = rational_quadratic(np.array([-5., 5.]), X, Y, D)
assert np.array_equal(tail, np.array([-5., 5.])) and np.array_equal(tail_ld, [0., 0.])

# Barrido de nudos, vecindad de fronteras e inversa tanto dentro como fuera.
grid = np.linspace(-5, 5, 2001)
near_knots = (X[:, None] + np.array([-1e-10, 0, 1e-10])).flatten()
points = np.concatenate((grid, near_knots))
mapped, logdet = rational_quadratic(points, X, Y, D)
restored, inverse_ld = rational_quadratic(mapped, X, Y, D, inverse=True)
roundtrip_error = float(np.max(np.abs(restored - points)))
logdet_error = float(np.max(np.abs(logdet + inverse_ld)))
assert roundtrip_error < 1e-12 and logdet_error < 1e-12
assert np.all(np.diff(rational_quadratic(grid, X, Y, D)[0]) > 0)

# Derivada analítica frente a diferencias centrales, lejos de los nudos.
interior = np.array([-2.5, -1.4, -0.2, 0.5, 1.5, 2.6])
epsilon = 1e-5
above = rational_quadratic(interior + epsilon, X, Y, D)[0]
below = rational_quadratic(interior - epsilon, X, Y, D)[0]
numeric_derivative = (above - below) / (2 * epsilon)
analytical_derivative = np.exp(rational_quadratic(interior, X, Y, D)[1])
derivative_error = float(np.max(np.abs(numeric_derivative - analytical_derivative)))
assert derivative_error < 1e-8

# En este ejemplo las raíces cuadráticas se reducen también a una ecuación lineal.
linear_x = np.array([-1., 1.])
linear_d = np.array([1., 1.])
linear_y = rational_quadratic(grid, linear_x, linear_x, linear_d)[0]
assert np.allclose(rational_quadratic(linear_y, linear_x, linear_x, linear_d, inverse=True)[0], grid, atol=1e-14)
for invalid_y, invalid_d in (([ -3, -1.5, -1.5, 3 ], D), (Y, [1, .7, 0, 1]), (Y, [1, .7, 1.6, 2])):
    try:
        validate(X, invalid_y, invalid_d)
    except ValueError:
        pass
    else:
        raise AssertionError('Los parámetros inválidos deben rechazarse')

# Cuadratura determinista bajo una base normal. Una afín de una normal tiene
# asimetría y exceso de curtosis teóricos cero; el spline puede cambiarlos.
base = np.linspace(-8, 8, 8193)
weights = np.exp(-0.5 * base ** 2)
weights /= weights.sum()
values, curve_ld = rational_quadratic(base, X, Y, D)
mean = float(np.dot(weights, values))
variance = float(np.dot(weights, (values - mean) ** 2))
skewness = float(np.dot(weights, (values - mean) ** 3) / variance ** 1.5)
excess = float(np.dot(weights, (values - mean) ** 4) / variance ** 2 - 3)
print(f'Inversa: error máximo {roundtrip_error:.2e}; suma de logdet: {logdet_error:.2e}; derivada: {derivative_error:.2e}')
print(f'Spline: media={mean:.5f}, desviación={np.sqrt(variance):.5f}, asimetría={skewness:.5f}, exceso de curtosis={excess:.5f}')
print('Una transformación afín de una normal tiene asimetría y exceso de curtosis 0.')

CHECK = {'x': X.tolist(), 'y': Y.tolist(), 'derivatives': D.tolist(),
         'test_points': test_points.tolist(),
         'test_values': rational_quadratic(test_points, X, Y, D)[0].tolist(),
         'test_logdet': rational_quadratic(test_points, X, Y, D)[1].tolist(),
         'roundtrip_error': roundtrip_error, 'logdet_error': logdet_error,
         'derivative_error': derivative_error, 'mean': mean, 'variance': variance,
         'skewness': skewness, 'excess_kurtosis': excess}
