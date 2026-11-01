"""Difusión directa y posterior gaussiana, con tiempo matemático 1,...,T."""
import numpy as np

T = 100
beta = np.concatenate(([0.], np.linspace(0.0001, 0.08, T)))
alpha = 1 - beta
abar = np.cumprod(alpha)


def spiral(seed, n):
    rng = np.random.default_rng(seed)
    angle = rng.uniform(1.5 * np.pi, 4.5 * np.pi, n)
    xy = np.column_stack((angle * np.cos(angle), angle * np.sin(angle))) / 7
    return xy + 0.04 * rng.normal(size=xy.shape)


def q_sample(x0, t, noise):
    a = abar[np.asarray(t)]
    return np.sqrt(a)[..., None] * x0 + np.sqrt(1 - a)[..., None] * noise


def posterior(x0, xt, t):
    if not 1 <= t <= T:
        raise ValueError('t debe estar entre 1 y T')
    denominator = 1 - abar[t]
    c0 = np.sqrt(abar[t - 1]) * beta[t] / denominator
    ct = np.sqrt(alpha[t]) * (1 - abar[t - 1]) / denominator
    variance = beta[t] * (1 - abar[t - 1]) / denominator
    return c0 * x0 + ct * xt, variance


# Se generan pares mediante la cadena y se examina el residuo condicional.
rng_check = np.random.default_rng(1701)
test_t = 67
x0_check = np.array([0.7, -0.9])
n_check = 40000
previous = q_sample(np.broadcast_to(x0_check, (n_check, 2)), test_t - 1,
                    rng_check.normal(size=(n_check, 2)))
current = np.sqrt(alpha[test_t]) * previous + np.sqrt(beta[test_t]) * rng_check.normal(size=previous.shape)
post_mean, post_variance = posterior(x0_check, current, test_t)
residual = previous - post_mean
expected_mean = np.sqrt(abar[test_t]) * x0_check
expected_var = 1 - abar[test_t]
mean_error = np.max(np.abs(current.mean(axis=0) - expected_mean))
var_error = np.max(np.abs(current.var(axis=0) - expected_var))
residual_mean = np.max(np.abs(residual.mean(axis=0)))
residual_var_error = np.max(np.abs(residual.var(axis=0) - post_variance))
covariance = np.max(np.abs(np.mean((current - current.mean(axis=0)) * residual, axis=0)))
assert mean_error < .03 and var_error < .03
assert residual_mean < .004 and residual_var_error < .002 and covariance < .004
assert posterior(x0_check, current[0], 1)[1] == 0
print(f'MC n={n_check}, t={test_t}: error media marginal={mean_error:.5f}, varianza={var_error:.5f}.')
print(f'Residuo posterior: media máxima={residual_mean:.5f}, error varianza={residual_var_error:.5f}, covarianza con x_t={covariance:.5f}.')
print(f'β̃₁={posterior(x0_check, current[0], 1)[1]:.1f}; ᾱ_T={abar[-1]:.6f}.')
