"""Entrena un FFJORD corto en el tablero de m19-l01 y exporta trayectorias reales."""
import copy
import json
import math
import os
from pathlib import Path

import numpy as np
import torch
from torch import nn
from torchdiffeq import odeint
from compare_flows import FFJORD, board

torch.set_num_threads(2)


class ExactRHS(nn.Module):
    """Traza exacta en 2D. Signo positivo: integra el logdet de la trayectoria."""
    def __init__(self, field):
        super().__init__()
        self.field, self.nfe = field, 0
    def forward(self, t, state):
        self.nfe += 1
        x, _ = state
        with torch.enable_grad():
            x = x.detach().requires_grad_(True)
            velocity = self.field(t, x)
            trace = sum(torch.autograd.grad(velocity[:, j].sum(), x, retain_graph=True)[0][:, j]
                        for j in range(2))
        return velocity.detach(), trace.detach()


def exact_nll(model, x, rtol=1e-5, atol=1e-5):
    rhs = ExactRHS(model.field)
    values, ld = odeint(rhs, (x, x.new_zeros(len(x))), x.new_tensor([1.0, 0.0]),
                        method='dopri5', rtol=rtol, atol=atol)
    z = values[-1]
    log_base = (-0.5 * (z.square() + math.log(2 * math.pi))).sum(1)
    return float(-(log_base + ld[-1]).mean()), rhs.nfe


def main():
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    updates = int(os.environ.get('ORYON_WIDGET_STEPS', '200'))
    if updates < 1 or updates > 1000:
        raise ValueError('ORYON_WIDGET_STEPS debe estar entre 1 y 1000')
    torch.manual_seed(1330)
    if device.type == 'cuda':
        torch.cuda.manual_seed_all(1330)
    model = FFJORD(2, width=32).to(device)
    train = torch.from_numpy(board(2048, 1331)).to(device)
    val = torch.from_numpy(board(128, 1332)).to(device)
    test = torch.from_numpy(board(128, 1333)).to(device)
    model.eval()
    initial, _ = exact_nll(model, test)
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
    index_rng = torch.Generator().manual_seed(1334)
    probe_rng = torch.Generator().manual_seed(1335)
    best, best_step, best_state = float('inf'), 0, None
    for step in range(1, updates + 1):
        model.train()
        indices = torch.randint(len(train), (64,), generator=index_rng).to(device)
        eps = (2 * torch.randint(0, 2, (64, 2), generator=probe_rng) - 1).to(device=device, dtype=train.dtype)
        optimizer.zero_grad(set_to_none=True)
        loss = -model.log_prob(train[indices], eps).mean()
        if not torch.isfinite(loss):
            raise FloatingPointError('La pérdida FFJORD no es finita')
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 10.0, error_if_nonfinite=True)
        optimizer.step()
        if step % 50 == 0 or step == updates:
            model.eval()
            val_nll, _ = exact_nll(model, val)
            if val_nll < best:
                best, best_step = val_nll, step
                best_state = copy.deepcopy(model.state_dict())
            print(f'paso {step}: validación NLL con traza exacta {val_nll:.5f}; mejor {best_step}', flush=True)
    model.load_state_dict(best_state)
    model.eval()
    final, test_nfe = exact_nll(model, test)
    rng = np.random.default_rng(1336)
    points = torch.from_numpy(rng.normal(size=(64, 2)).astype('float32')).to(device)
    log_density = -0.5 * (points.square() + math.log(2 * math.pi)).sum(1)
    times = np.linspace(0, 1, 21)
    states, densities, counts = [points.cpu().tolist()], [log_density.cpu().tolist()], [0]
    cumulative = 0
    for left, right in zip(times[:-1], times[1:]):
        rhs = ExactRHS(model.field)
        state, forward_logdet = odeint(rhs, (points, points.new_zeros(len(points))),
                                       points.new_tensor([left, right]), method='dopri5', rtol=1e-5, atol=1e-5)
        points = state[-1].detach()
        log_density = (log_density - forward_logdet[-1]).detach()
        if not torch.isfinite(points).all() or not torch.isfinite(log_density).all():
            raise FloatingPointError('La trayectoria o densidad no es finita')
        cumulative += rhs.nfe
        states.append(points.cpu().tolist())
        densities.append(log_density.cpu().tolist())
        counts.append(cumulative)
    target = Path(__file__).with_name('cnf-data.json')
    weights = {name: value.detach().cpu().tolist() for name, value in model.field.state_dict().items()}
    data = {'times': times.tolist(), 'states': states, 'log_density': densities,
            'cumulative_nfe': counts, 'method': 'dopri5 por intervalos; traza exacta 2D',
            'nfe_note': 'Contador acumulado de evaluaciones de campo en 20 integraciones reiniciadas, no de un solo solve.',
            'rtol': 1e-5, 'atol': 1e-5, 'training_rtol': model.rtol, 'training_atol': model.atol,
            'model_seed': 1330, 'train_seed': 1331, 'validation_seed': 1332,
            'test_seed': 1333, 'batch_seed': 1334, 'probe_seed': 1335, 'particle_seed': 1336,
            'particle_count': len(points), 'training_updates': updates, 'batch_size': 64, 'learning_rate': 0.001,
            'best_step': best_step, 'initial_test_nll': initial, 'final_test_nll': final,
            'best_val_nll': best, 'test_nfe': test_nfe, 'training_probe': 'Rademacher fija por integración',
            'train_count': len(train), 'val_count': len(val), 'test_count': len(test),
            'weights': weights, 'checkpoint_origin': 'Mejor estado por NLL de validación con traza exacta; entrenado en train_cnf_widget.py.'}
    target.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'Test NLL inicial={initial:.5f}, final={final:.5f}; NFE acumulado={cumulative}; salida={target}', flush=True)
    del model, train, val, test, points, optimizer, best_state
    if device.type == 'cuda':
        torch.cuda.empty_cache()


if __name__ == '__main__':
    main()
