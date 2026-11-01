"""Regenera pesos y trayectorias del laboratorio para el interactivo."""
import json
from pathlib import Path

folder = Path(__file__).resolve().parent
scope = {}
for name in ('ddpm_setup.py', 'ddpm_network.py', 'ddpm_train.py', 'ddpm_sample.py'):
    exec(compile((folder / name).read_text(encoding='utf-8'), name, 'exec'), scope)
result = {
    'description': 'Entrenamiento corto de DDPM 2D con NumPy, no un modelo convergido.',
    'T': scope['T'], 'beta': scope['beta'].tolist(), 'alpha_bar': scope['abar'].tolist(),
    'architecture': 'tanh(tanh([x,y,sin(pi*t/T),cos(pi*t/T)]@W1+b1)@W2+b2)@W3+b3',
    'weights': [p.tolist() for p in scope['params']],
    'spiral': 'angle uniforme [1.5*pi,4.5*pi]; x=angle*cos(angle)/7, y=angle*sin(angle)/7; ruido gaussiano std 0.04',
    'seeds': {'train': 1720, 'test': 1721, 'initialization': 1722, 'optimization': 1723,
              'evaluation_noise': 1724, 'sampler_initial': 1730, 'sampler_noise': 1731},
    'train_size': len(scope['train']), 'test_size': len(scope['test']),
    'updates': scope['N_UPDATES'], 'batch_size': scope['BATCH'],
    'optimizer': 'Adam lr=0.002, beta1=0.9, beta2=0.999, eps=1e-8',
    'training_curve': scope['curve'], 'test_noise_mse_total_by_t': scope['error_by_t'],
    'reference_test_points': scope['test'][:256].tolist(),
    'trajectory_t_order': list(range(scope['T'], -1, -1)),
    'estimate_t_order': list(range(scope['T'], 0, -1)),
    'trajectory_beta': scope['trajectory_beta'].tolist(),
    'x0_estimates_beta': scope['estimate_beta'].tolist(),
    'trajectory_posterior': scope['trajectory_post'].tolist(),
    'x0_estimates_posterior': scope['estimate_post'].tolist(),
}
(folder / 'ddpm-short.json').write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
