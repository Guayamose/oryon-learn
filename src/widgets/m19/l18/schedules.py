"""Coseno de Nichol y Dhariwal y rescalado de Lin para SNR terminal cero."""


def cosine_schedule(T, offset=.008, max_beta=.999):
    if T < 2 or offset < 0 or not 0 < max_beta < 1:
        raise ValueError('Parámetros de schedule inválidos')
    u = np.arange(T + 1, dtype=np.float64) / T
    f = np.cos((u + offset) / (1 + offset) * np.pi / 2) ** 2
    beta = np.minimum(1 - f[1:] / f[:-1], max_beta)
    return np.concatenate(([0.], beta))


def zero_terminal_snr(beta):
    beta = np.asarray(beta, dtype=np.float64)
    if len(beta) < 3 or beta[0] != 0 or np.any(beta[1:] <= 0) or np.any(beta[1:] >= 1):
        raise ValueError('Se esperan β₀=0 y 0<βₜ<1')
    root = np.sqrt(np.cumprod(1 - beta)[1:])
    first, last = root[0], root[-1]
    if first <= last:
        raise ValueError('El primer nivel debe contener más señal que el terminal')
    transformed = (root - last) * first / (first - last)
    new_bar = np.concatenate(([1.], transformed ** 2))
    new_beta = np.concatenate(([0.], 1 - new_bar[1:] / new_bar[:-1]))
    return new_beta, new_bar


original_beta = cosine_schedule(1000)
original_bar = np.cumprod(1 - original_beta)
fixed_beta, fixed_bar = zero_terminal_snr(original_beta)
assert np.isclose(original_bar[1], fixed_bar[1], atol=1e-15, rtol=0)
assert fixed_bar[-1] == 0 and fixed_beta[-1] == 1
assert np.all(fixed_beta[1:-1] > 0) and np.all(fixed_beta[1:-1] < 1)
assert np.all(np.diff(fixed_bar) < 0)
print(f'Coseno capado: ᾱ₁={original_bar[1]:.10f}, ᾱ_T={original_bar[-1]:.10g}.')
print(f'Lin: ᾱ₁={fixed_bar[1]:.10f}, ᾱ_T={fixed_bar[-1]:.1f}, β_T={fixed_beta[-1]:.1f}.')
# La conversión desde v es finita incluso al final de ruido puro.
terminal_x, terminal_eps = from_v(eps, -x0, np.sqrt(fixed_bar[-1]), np.sqrt(1 - fixed_bar[-1]))
assert np.all(np.isfinite(terminal_x)) and np.allclose(terminal_x, x0)
assert np.allclose(terminal_eps, eps)
print('En el terminal, v=-x₀ y la conversión a x₀ permanece finita.')
