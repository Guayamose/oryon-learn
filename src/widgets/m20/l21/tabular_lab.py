"""Pérdidas de preferencia y un experimento binario reproducible."""
import math

def sigmoid(x):
    return 1 / (1 + math.exp(-x)) if x >= 0 else math.exp(x) / (1 + math.exp(x))

def softplus(x):
    return max(x, 0) + math.log1p(math.exp(-abs(x)))

def objective(method, x, beta, tau, gamma, anchor=-2.):
    if method == 'dpo': return softplus(-beta*x), -beta*sigmoid(-beta*x)
    if method == 'ipo':
        d = x - 1/(2*tau)
        return d*d, 2*d
    if method == 'simpo': return softplus(gamma-beta*x), -beta*sigmoid(gamma-beta*x)
    if method == 'slic': return max(0., gamma-x), -1. if x < gamma else 0.
    if method != 'orpo': raise ValueError('Método desconocido')
    chosen = anchor+x
    if chosen >= 0 or anchor >= 0: raise ValueError('Log-medias deben ser negativas')
    def odds(logp): return logp - math.log(-math.expm1(logp))
    difference = odds(chosen) - odds(anchor)
    return softplus(-difference), -sigmoid(-difference)/(-math.expm1(chosen))

def reward_fit(n, penalty):
    if n <= 0 or penalty <= 0: raise ValueError('Parámetros deben ser positivos')
    lo, hi = 0., n/penalty
    for _ in range(100):
        mid = (lo+hi)/2
        if penalty*mid - n*sigmoid(-mid) > 0: hi = mid
        else: lo = mid
    return (lo+hi)/2

def binary_experiment(beta, tau, n, penalty, steps=200):
    dpo, ipo = 0., 0.
    gap = reward_fit(n, penalty)
    rows = []
    for step in range(steps+1):
        rows.append((step, sigmoid(-dpo), sigmoid(-ipo), dpo, ipo))
        dpo -= .1*objective('dpo', dpo, beta, tau, 0.)[1]
        ipo -= .1*objective('ipo', ipo, beta, tau, 0.)[1]
    return {'rows':rows, 'reward_gap':gap, 'rlhf_rejected':sigmoid(-gap/beta),
            'ipo_limit':sigmoid(-1/(2*tau))}

methods = ['dpo', 'ipo', 'simpo', 'slic', 'orpo']
beta, tau, gamma = 1., .5, .5
eps = 1e-6
errors = []
for method in methods:
    for x in [-1.5, -.2, .2, 1.2]:
        loss, derivative = objective(method, x, beta, tau, gamma)
        numerical = (objective(method, x+eps, beta, tau, gamma)[0]
                     - objective(method, x-eps, beta, tau, gamma)[0])/(2*eps)
        errors.append(abs(derivative-numerical))
assert max(errors) < 1e-8
assert objective('slic', gamma, beta, tau, gamma)[1] == 0  # subgradiente elegido
result = binary_experiment(beta, tau, 10, 1.)
gap = result['reward_gap']
assert abs(gap - 10*sigmoid(-gap)) < 1e-12
assert abs(result['rows'][-1][2]-result['ipo_limit']) < 1e-12
assert all(0 < row[1] < 1 and 0 < row[2] < 1 for row in result['rows'])
simpo_numeric = objective('simpo', .4, 2., .5, 1.)[0]
print('Errores máximos de derivada frente a diferencias finitas:', max(errors))
print('En x = 0, pérdida y derivada:', {name:objective(name, 0., beta, tau, gamma) for name in methods})
print('Ajuste RM: diferencia, derivada del objetivo:', gap, gap-10*sigmoid(-gap))
print('RLHF con RM regularizado: π rechazada:', result['rlhf_rejected'])
print('DPO e IPO, paso 200 (paso, π rechazada DPO, π rechazada IPO, logit DPO, logit IPO):', result['rows'][-1])
print('Límite IPO:', result['ipo_limit'])
print('Ejercicio SimPO:', simpo_numeric)
print('DPO se aproxima a probabilidad cero; ningún logit finito la alcanza.')
