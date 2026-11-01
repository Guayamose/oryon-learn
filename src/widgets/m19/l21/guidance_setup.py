"""Tres clases gaussianas con scores, clasificador y densidad exactos."""
import numpy as np
from scipy.special import logsumexp
from scipy.integrate import cumulative_trapezoid, solve_ivp
from scipy.stats import kstest

CENTERS = np.array([-1.3, 0., 1.3])
STD = .65
CLASS = 2
T = 1.


def beta(t):
    return .1 + 4.9*t


def mixture(t):
    a = np.exp(-.5*(.1*t + 2.45*t*t))
    var = a*a*STD*STD + 1-a*a
    return a*CENTERS, var


def fields(x, t):
    x = np.asarray(x)
    means, var = mixture(t)
    delta = means - x[..., None]
    logits = -.5 * delta**2/var
    weights = np.exp(logits-logsumexp(logits, axis=-1, keepdims=True))
    cond = delta[..., CLASS]/var
    uncond = np.sum(weights*delta, axis=-1)/var
    logpc = logits[..., CLASS] - .5*np.log(2*np.pi*var)
    logpost = logits[..., CLASS]-logsumexp(logits, axis=-1)
    return cond, uncond, logpc, logpost


def guided_score(x, t, w):
    cond, uncond, _, _ = fields(x, t)
    return cond + w*(cond-uncond)


def classifier_score(x, t, w):
    x = np.asarray(x)
    means, var = mixture(t)
    logits = -.5*(x[..., None]-means)**2/var
    posterior = np.exp(logits-logsumexp(logits, axis=-1, keepdims=True))
    grad_log_class = (means[CLASS]-np.sum(posterior*means, axis=-1))/var
    conditional = (means[CLASS]-x)/var
    return conditional + w*grad_log_class


def tilted_log_density(x, t, w):
    _, _, logpc, logpost = fields(x, t)
    return logpc + w*logpost


check_x = np.linspace(-3, 3, 9)
for time in (.2, .8):
    h = 1e-5
    fd = (tilted_log_density(check_x+h, time, 3) - tilted_log_density(check_x-h, time, 3))/(2*h)
    assert np.allclose(fd, guided_score(check_x, time, 3), atol=1e-8, rtol=0)
    assert np.allclose(guided_score(check_x, time, 3), classifier_score(check_x, time, 3))
print('Score inclinado y guía por clasificador coinciden; diferencias finitas verificadas.')
print('Convención: w=0 score condicional; escala alternativa s=1+w.')
