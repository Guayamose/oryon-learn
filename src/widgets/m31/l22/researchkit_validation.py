"""AdamW NumPy y registro de pruebas para una escalera de validación."""
from dataclasses import dataclass
import numpy as np


@dataclass
class ValidationRecord:
    stage: str
    failure: str
    result: str

    def validate(self):
        if not all(x.strip() for x in (self.stage, self.failure, self.result)):
            raise ValueError('Registra etapa, posible fallo y resultado observado')


class NumpyAdamW:
    def __init__(self, initial, lr=.01, beta1=.9, beta2=.999, eps=1e-8, weight_decay=0.):
        if lr < 0 or eps <= 0 or weight_decay < 0 or not (0 <= beta1 < 1 and 0 <= beta2 < 1):
            raise ValueError('Hiperparámetros fuera de rango')
        self.w = np.array(initial, dtype=float, copy=True)
        self.m = np.zeros_like(self.w)
        self.v = np.zeros_like(self.w)
        self.t = 0
        self.lr, self.beta1, self.beta2, self.eps, self.wd = lr, beta1, beta2, eps, weight_decay

    def step(self, grad):
        grad = np.asarray(grad, dtype=float)
        if grad.shape != self.w.shape or not np.isfinite(grad).all():
            raise ValueError('Gradiente incompatible o no finito')
        self.t += 1
        self.m = self.beta1 * self.m + (1-self.beta1) * grad
        self.v = self.beta2 * self.v + (1-self.beta2) * grad**2
        mhat = self.m / (1-self.beta1**self.t)
        vhat = self.v / (1-self.beta2**self.t)
        self.w = (1-self.lr*self.wd)*self.w - self.lr*mhat/(np.sqrt(vhat)+self.eps)
        return self.w.copy()
