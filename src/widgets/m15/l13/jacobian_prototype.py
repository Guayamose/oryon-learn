"""Producto real de jacobianos de una MLP diminuta; solo NumPy y CPU.

Cada capa tiene anchura 8, sesgo cero y W=escala*Q, con Q ortogonal QR.
Las semillas fijan los pesos, entrada y dirección del gradiente terminal.
Se expresa como log10 la norma cero con None, sin falsa precisión de SVD.
"""
import json
from pathlib import Path

import numpy as np


def run(depth, scale, activation, seed=13, width=8):
    generator = np.random.default_rng(seed)
    x = generator.standard_normal(width)
    terminal = generator.standard_normal(width)
    terminal /= np.linalg.norm(terminal)
    weights, jacobians, states = [], [], [x.copy()]
    for _ in range(depth):
        q, r = np.linalg.qr(generator.standard_normal((width, width)))
        q *= np.where(np.diag(r) >= 0, 1., -1.)
        weight = scale * q
        z = weight @ x
        if activation == 'sigmoide':
            x = 1 / (1 + np.exp(-np.clip(z, -500, 500)))
            derivative = x * (1-x)
        elif activation == 'tanh':
            x = np.tanh(z)
            derivative = 1-x*x
        elif activation == 'relu':
            x = np.maximum(z, 0)
            derivative = (z > 0).astype(float)
        else:
            raise ValueError('activación desconocida')
        weights.append(weight)
        jacobians.append(derivative[:, None] * weight)
        states.append(x.copy())

    gradient = terminal.copy()
    gradient_norms = [None] * (depth+1)
    gradient_norms[-1] = float(np.linalg.norm(gradient))
    for i in range(depth-1, -1, -1):
        gradient = jacobians[i].T @ gradient
        gradient_norms[i] = float(np.linalg.norm(gradient))

    product = np.eye(width)
    for jacobian in jacobians:
        product = jacobian @ product
    singular_values = np.linalg.svd(product, compute_uv=False)
    threshold = np.finfo(float).eps * width * singular_values[0]
    resolved = [float(v) if v > threshold else None for v in singular_values]
    difference = np.linalg.norm(product.T @ terminal - gradient)
    gradient_scale = max(np.linalg.norm(gradient), np.linalg.norm(product.T @ terminal))
    assert difference == 0 if gradient_scale == 0 else difference / gradient_scale < 1e-10
    return {'depth': depth, 'scale': scale, 'activation': activation, 'seed': seed,
            'gradient_norms': gradient_norms, 'singular_values_resolved': resolved,
            'structural_rank_upper_bound': min(int(np.count_nonzero(np.any(j != 0, axis=1))) for j in jacobians) if activation == 'relu' else None,
            'svd_relative_threshold': float(np.finfo(float).eps * width),
            'jacobians': jacobians, 'weights': weights, 'states': states,
            'terminal': terminal, 'input_gradient': gradient}


def forward(x, weights, activation):
    for w in weights:
        z = w @ x
        if activation == 'sigmoide': x = 1/(1+np.exp(-np.clip(z, -500, 500)))
        elif activation == 'tanh': x = np.tanh(z)
        else: x = np.maximum(z, 0)
    return x


if __name__ == '__main__':
    # Comprobación independiente de la VJP por diferencias centrales.
    case = run(5, 1.2, 'tanh')
    epsilon = 1e-6
    basis = np.eye(8)
    finite = np.array([case['terminal'] @ (
        forward(case['states'][0]+epsilon*e, case['weights'], 'tanh') -
        forward(case['states'][0]-epsilon*e, case['weights'], 'tanh')) / (2*epsilon)
        for e in basis])
    error = float(np.max(np.abs(finite-case['input_gradient'])))
    assert error < 1e-8
    rows = []
    for activation in ('sigmoide', 'tanh', 'relu'):
        for scale in (.5, 1., 2., 4.):
            for depth in (1, 5, 10, 20, 50, 75, 100):
                result = run(depth, scale, activation)
                rows.append({k: result[k] for k in ('activation', 'scale', 'depth',
                             'seed', 'gradient_norms', 'singular_values_resolved',
                             'svd_relative_threshold', 'structural_rank_upper_bound')})
    destination = Path(__file__).with_name('jacobian-prototype.json')
    destination.write_text(json.dumps({'finite_difference_max_error': error,
                                      'runs': rows}, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Diferencia máxima VJP frente a diferencias finitas:', error)
    print('Combinaciones:', len(rows))
    for row in rows:
        if row['depth'] == 100:
            print(row['activation'], row['scale'], 'gradiente inicial', row['gradient_norms'][0],
                  'singulares resueltos', sum(v is not None for v in row['singular_values_resolved']))
