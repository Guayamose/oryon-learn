"""Registro de ideas y simulación de carteras independientes con hitos."""
from dataclasses import dataclass
import numpy as np


@dataclass
class Idea:
    question: str
    hypothesis: str
    closest_work: str
    quick_test: str
    kill_rule: str
    feasibility: int
    interest: int
    novelty: int
    significance: int

    def validate(self):
        if not all(x.strip() for x in (self.question, self.hypothesis, self.closest_work,
                                       self.quick_test, self.kill_rule)):
            raise ValueError('Completa pregunta, hipótesis, antecedente, prueba y criterio')
        scores = (self.feasibility, self.interest, self.novelty, self.significance)
        if any(isinstance(x, bool) or not isinstance(x, int) or not 0 <= x <= 10 for x in scores):
            raise ValueError('Las puntuaciones deben ser enteros entre 0 y 10')


def simulate_portfolio(projects, policy, n_sims, seed=21):
    """Beneficio neto simulado; p, detect y false_stop son probabilidades.

    Proyectos independientes, coste dividido en dos mitades. La señal detiene
    un fracaso con probabilidad detect y un éxito con probabilidad false_stop.
    """
    if policy not in ('continue', 'stop'):
        raise ValueError('Política desconocida')
    if isinstance(n_sims, bool) or not isinstance(n_sims, int) or n_sims < 1:
        raise ValueError('n_sims debe ser entero positivo')
    generator = np.random.default_rng(seed)
    result = np.zeros(n_sims)
    for project in projects:
        p, reward, cost, detect, false_stop = (project[k] for k in
                                                ('p', 'reward', 'cost', 'detect', 'false_stop'))
        if not all(np.isfinite(x) for x in (p, reward, cost, detect, false_stop)):
            raise ValueError('Valores no finitos')
        if not (0 <= p <= 1 and 0 <= detect <= 1 and 0 <= false_stop <= 1 and reward >= 0 and cost >= 0):
            raise ValueError('Probabilidades o magnitudes fuera de rango')
        success = generator.random(n_sims) < p
        signal = generator.random(n_sims) < np.where(success, false_stop, detect)
        stopped = signal if policy == 'stop' else np.zeros(n_sims, dtype=bool)
        result += np.where(stopped, -cost / 2, success * reward - cost)
    return result
