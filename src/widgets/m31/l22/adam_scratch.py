"""Adam con L2 acoplada y Adam con decaimiento desacoplado; sin AMSGrad."""
import math
import torch


class AdamFromScratch(torch.optim.Optimizer):
    def __init__(self, params, lr=1e-3, betas=(0.9, 0.999), eps=1e-8, weight_decay=0):
        if lr < 0 or eps < 0 or weight_decay < 0 or not all(0 <= b < 1 for b in betas):
            raise ValueError('Hiperparámetros fuera de rango')
        super().__init__(params, dict(lr=lr, betas=betas, eps=eps, weight_decay=weight_decay))

    @torch.no_grad()
    def step(self, closure=None):
        loss = None
        if closure is not None:
            with torch.enable_grad():
                loss = closure()
        for group in self.param_groups:
            beta1, beta2 = group['betas']
            for param in group['params']:
                if param.grad is None:
                    continue
                grad = param.grad
                if grad.is_sparse:
                    raise RuntimeError('Gradientes dispersos no compatibles')
                state = self.state[param]
                if not state:
                    state['step'] = 0
                    state['exp_avg'] = torch.zeros_like(param)
                    state['exp_avg_sq'] = torch.zeros_like(param)
                state['step'] += 1
                step = state['step']
                if self.decoupled:
                    param.mul_(1 - group['lr'] * group['weight_decay'])
                elif group['weight_decay']:
                    grad = grad.add(param, alpha=group['weight_decay'])
                mean, square = state['exp_avg'], state['exp_avg_sq']
                mean.mul_(beta1).add_(grad, alpha=1-beta1)
                square.mul_(beta2).addcmul_(grad, grad, value=1-beta2)
                denom = square.sqrt().div_(math.sqrt(1-beta2**step)).add_(group['eps'])
                param.addcdiv_(mean, denom, value=-group['lr']/(1-beta1**step))
        return loss

    decoupled = False


class AdamWFromScratch(AdamFromScratch):
    decoupled = True
