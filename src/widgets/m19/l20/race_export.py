"""Carrera reproducible con los pesos entrenados de la lección m19-l17."""
import json
from pathlib import Path

import numpy as np

source = Path('src/widgets/m19/l17/ddpm-short.json')
data = json.loads(source.read_text(encoding='utf-8'))
T = data['T']
bar = np.asarray(data['alpha_bar'], dtype=np.float64)
sigma = np.sqrt((1 - bar) / bar)
params = [np.asarray(value, dtype=np.float64) for value in data['weights']]


def predict(xt, time):
    phase = np.pi * time / T
    inp = np.column_stack((xt, np.full(len(xt), np.sin(phase)), np.full(len(xt), np.cos(phase))))
    h1 = np.tanh(inp @ params[0] + params[1])
    h2 = np.tanh(h1 @ params[2] + params[3])
    return h2 @ params[4] + params[5]


def denoiser(z, level):
    # Interpolación lineal de log ᾱ, no entrenamiento continuo adicional.
    desired = -np.log1p(level * level)
    time = float(np.interp(desired, np.log(bar)[::-1], np.arange(T+1)[::-1]))
    a = 1 / np.sqrt(1 + level * level)
    eps = predict(a * z, time)
    return z - level * eps


initial = np.random.default_rng(2010).normal(size=(64, 2))
reference = np.asarray(data['reference_test_points'][:64], dtype=np.float64)
angles = np.pi * np.arange(32) / 32
directions = np.column_stack((np.cos(angles), np.sin(angles)))


def sliced_w1(points):
    projected_a = np.sort(points @ directions.T, axis=0)
    projected_b = np.sort(reference @ directions.T, axis=0)
    return float(np.mean(np.abs(projected_a - projected_b)))


def run(method, steps):
    # Mismos índices de difusión en las cuatro ramas; 0 es el estado limpio.
    indices = np.rint(np.linspace(T, 0, steps+1)).astype(int)
    if np.any(np.diff(indices) >= 0):
        raise ValueError('El presupuesto debe estar entre 1 y T')
    noise_rng = np.random.default_rng(2011)
    xt = initial.copy()
    frames, evaluations = [xt.copy()], [0]
    nfe = 0
    old_denoised = None
    old_h = None
    for ti, tj in zip(indices[:-1], indices[1:]):
        a = np.sqrt(bar[ti])
        z = xt / a
        d = denoiser(z, sigma[ti]); nfe += 1
        if method == 'ddpm':
            jump_beta = 1 - bar[ti] / bar[tj]
            c0 = np.sqrt(bar[tj]) * jump_beta / (1 - bar[ti])
            ct = np.sqrt(bar[ti] / bar[tj]) * (1 - bar[tj]) / (1 - bar[ti])
            xt = c0 * d + ct * xt
            if tj > 0:
                xt += np.sqrt(jump_beta) * noise_rng.normal(size=xt.shape)
        elif tj == 0:
            # El último paso a σ=0 usa D(z,σ), sin consultar la red en 0.
            xt = d
        elif method == 'ddim':
            z = z + (sigma[tj] - sigma[ti]) * (z-d) / sigma[ti]
            xt = np.sqrt(bar[tj]) * z
        elif method == 'heun':
            derivative = (z-d) / sigma[ti]
            estimate = z + (sigma[tj] - sigma[ti]) * derivative
            d2 = denoiser(estimate, sigma[tj]); nfe += 1
            derivative2 = (estimate-d2) / sigma[tj]
            z = z + .5 * (sigma[tj] - sigma[ti]) * (derivative + derivative2)
            xt = np.sqrt(bar[tj]) * z
        elif method == 'dpmpp2m':
            h = np.log(sigma[ti] / sigma[tj])
            corrected = d if old_denoised is None else (1 + .5*h/old_h)*d - (.5*h/old_h)*old_denoised
            z = (sigma[tj] / sigma[ti]) * z - np.expm1(-h) * corrected
            xt = np.sqrt(bar[tj]) * z
            old_denoised, old_h = d, h
        else:
            raise ValueError('Método desconocido')
        if not np.isfinite(xt).all():
            raise FloatingPointError('La trayectoria dejó de ser finita')
        frames.append(xt.copy())
        evaluations.append(nfe)
    return {'times': indices.tolist(), 'nfe': evaluations, 'trajectory': np.stack(frames).tolist(),
            'sliced_w1': sliced_w1(xt)}


cases = {method: {str(n): run(method, n) for n in (10, 20, 50, 100)}
         for method in ('ddpm', 'ddim', 'heun', 'dpmpp2m')}
result = {'description': 'Modelo ε entrenado en m19-l17; una ejecución corta, no un benchmark de calidad.',
          'source': 'src/widgets/m19/l17/ddpm-short.json y celdas del MDX m19-l17',
          'weights_seed': data['seeds'], 'reference_test_seed': data['seeds']['test'],
          'sample_seed': 2010, 'ddpm_noise_seed': 2011, 'data': reference.tolist(),
          'reference_count': 64, 'directions': directions.tolist(),
          'distance': 'Sliced W1: media en 32 direcciones de la distancia entre cuantiles empíricos 1D; 64 vs 64 puntos.',
          'schedule': 'Índices enteros por redondeo de una malla uniforme de t=100 a 0; log ᾱ interpolado para denoiser continuo.',
          'cases': cases}
path = Path('src/widgets/m19/l20/race-data.json')
path.write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
for method, records in cases.items():
    for n, record in records.items():
        print(f'{method} {n} pasos, NFE={record["nfe"][-1]}, sliced W1={record["sliced_w1"]:.6f}')
