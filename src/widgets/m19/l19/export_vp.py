"""Trajectorias reproducibles con mismo prior terminal para el interactivo."""
import json
from pathlib import Path

folder = Path(__file__).resolve().parent
scope = {}
exec(compile((folder / 'vp_mixture.py').read_text(encoding='utf-8'), 'vp_mixture.py', 'exec'), scope)
np = scope['np']
T = 100
n = 64
times = np.linspace(1., 0., T + 1)
initial = scope['sample_marginal'](1., n, 2, 1950)


def field(x, t, eta):
    score = scope['mix_fields'](x, t)[1]
    return -.5 * scope['beta'](t) * (x + (1 + eta ** 2) * score)


def euler(eta):
    rng = np.random.default_rng(1951)
    x = initial.copy()
    states = [x.copy()]
    for i in range(T):
        dt = times[i] - times[i + 1]
        x += -dt * field(x, times[i], eta) + eta * np.sqrt(scope['beta'](times[i]) * dt) * rng.normal(size=x.shape)
        states.append(x.copy())
    return np.stack(states)


def rhs(t, y):
    return field(y.reshape(n, 2), t, 0).ravel()


ode = scope['solve_ivp'](rhs, (1., 0.), initial.ravel(), t_eval=times, rtol=1e-5, atol=1e-6)
if not ode.success:
    raise RuntimeError(ode.message)
result = {'description': 'Trayectorias de ejemplo con score exacto; EDE con discretización finita.',
          'weights': scope['WEIGHTS'].tolist(), 'centers': scope['CENTERS'].tolist(),
          'initial_component_std': scope['STD0'], 'beta': '0.1 + 4.9*t',
          'initial_seed': 1950, 'brownian_seed': 1951, 'prior': 'mezcla terminal exacta',
          'times': times.tolist(), 'samples': n, 'sde_steps': T,
          'ode_rtol': 1e-5, 'ode_atol': 1e-6, 'ode_nfe': ode.nfev,
          'ode_eta0': ode.y.T.reshape(T + 1, n, 2).tolist(),
          'sde_eta05': euler(.5).tolist(), 'sde_eta1': euler(1.).tolist()}
(folder / 'vp-trajectories.json').write_text(json.dumps(result, ensure_ascii=False), encoding='utf-8')
print(f'Exportadas {n} trayectorias, {T} pasos EDE; NFE EDO={ode.nfev}.')
