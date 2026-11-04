"""Cuantización NF4 didáctica con pesos reales y referencias autocontenidas."""
import json
from statistics import NormalDist
import numpy as np

# El generador sustituye esta cadena por los 512 pesos BF16 reales del JSON.
W = np.asarray(json.loads('__WEIGHTS_JSON__'), dtype=np.float64)
CANONICAL = np.array([-1.0, -0.6961928009986877, -0.5250730514526367,
    -0.39491748809814453, -0.28444138169288635, -0.18477343022823334,
    -0.09105003625154495, 0.0, 0.07958029955625534, 0.16093020141124725,
    0.24611230194568634, 0.33791524171829224, 0.44070982933044434,
    0.5626170039176941, 0.7229568362236023, 1.0])

def nf4_from_quantiles():
    normal = NormalDist(); offset = 0.9677083
    pos = [normal.inv_cdf(p) for p in np.linspace(offset, .5, 9)[:-1]]
    neg = [-normal.inv_cdf(p) for p in np.linspace(offset, .5, 8)[:-1]]
    values = np.array(sorted(neg + [0.] + pos))
    return values / values[-1]

def quantize(w, levels, block=64):
    w = np.asarray(w, dtype=np.float64)
    levels = np.asarray(levels, dtype=np.float64)
    if w.ndim != 1 or not np.all(np.isfinite(w)) or not isinstance(block, int) or block < 1:
        raise ValueError('Se necesita un vector finito y un tamaño de bloque positivo')
    if levels.ndim != 1 or not 2 <= len(levels) <= 256 or not np.all(np.isfinite(levels)) or np.any(np.diff(levels) <= 0):
        raise ValueError('Los niveles deben estar ordenados y ser distintos')
    codes = np.empty(len(w), dtype=np.uint8); scales = []
    for start in range(0, len(w), block):
        part = w[start:start + block]; scale = float(np.max(np.abs(part)))
        scales.append(scale)
        normalized = part / scale if scale else np.zeros_like(part)
        codes[start:start + block] = np.argmin(abs(normalized[:, None] - levels[None, :]), axis=1)
    return codes, np.array(scales)

def dequantize(codes, scales, levels, block=64):
    codes, scales, levels = np.asarray(codes), np.asarray(scales), np.asarray(levels)
    if not isinstance(block, int) or block < 1 or scales.ndim != 1 or codes.ndim != 1 or levels.ndim != 1 or not np.all(np.isfinite(scales)) or np.any(scales < 0) or not np.all(np.isfinite(levels)):
        raise ValueError('Bloque o escalas inválidos')
    if len(scales) != (len(codes) + block - 1) // block: raise ValueError('Número de escalas incompatible')
    if not np.issubdtype(codes.dtype, np.integer) or np.any(codes < 0) or np.any(codes >= len(levels)):
        raise ValueError('Índices inválidos')
    return levels[codes] * np.repeat(scales, block)[:len(codes)]

def double_quantize(scales, group=256):
    # Control didáctico: enteros simétricos de 8 bits centrados por grupo.
    # bitsandbytes emplea su propio mapa dinámico de 8 bits; no son códigos idénticos.
    scales = np.asarray(scales, dtype=np.float64)
    if scales.ndim != 1 or not np.all(np.isfinite(scales)) or np.any(scales < 0) or not isinstance(group, int) or group < 1:
        raise ValueError('Escalas o tamaño de grupo inválidos')
    packed = np.zeros(len(scales), dtype=np.int8); means, factors = [], []
    for start in range(0, len(scales), group):
        part = scales[start:start + group]; mean = float(part.mean())
        span = float(np.max(np.abs(part - mean))); factor = span / 127 if span else 0.
        packed[start:start + group] = np.rint((part - mean) / factor).clip(-127, 127).astype(np.int8) if factor else 0
        means.append(mean); factors.append(factor)
    return packed, np.asarray(means), np.asarray(factors)

def double_dequantize(packed, means, factors, group=256):
    packed, means, factors = np.asarray(packed), np.asarray(means), np.asarray(factors)
    if not isinstance(group, int) or group < 1 or packed.ndim != 1 or means.ndim != 1 or factors.ndim != 1:
        raise ValueError('Estado de doble cuantización inválido')
    if len(means) != (len(packed) + group - 1) // group or len(factors) != len(means) or not np.all(np.isfinite(means)) or not np.all(np.isfinite(factors)) or np.any(factors < 0):
        raise ValueError('Escalas de segundo nivel inválidas')
    restored = np.repeat(means, group)[:len(packed)] + packed * np.repeat(factors, group)[:len(packed)]
    return np.maximum(restored, 0.)

def lloyd_max(train, n=16, iterations=30):
    # Ajuste escalar por centroides en los valores de calibración normalizados.
    centers = np.linspace(-1, 1, n)
    for _ in range(iterations):
        labels = np.argmin(abs(train[:, None] - centers), axis=1)
        updated = np.array([train[labels == i].mean() if np.any(labels == i) else c for i, c in enumerate(centers)])
        updated.sort()
        if np.allclose(updated, centers, atol=1e-12, rtol=0): break
        centers = updated
    return centers

def mse(x, y): return float(np.mean((x - y) ** 2))

DERIVED = nf4_from_quantiles()
NF4 = CANONICAL.copy()
INT4 = np.linspace(-1, 1, 15)  # entero simétrico con cero, un código redundante
FP4 = np.array([-1., -2/3, -1/2, -1/3, -1/4, -1/6, -1/192, 0.,
                 1/192, 1/6, 1/4, 1/3, 1/2, 2/3, 1.])
assert len(W) == 512 and np.allclose(DERIVED, CANONICAL, atol=2e-7, rtol=0)
assert np.count_nonzero(NF4 == 0) == 1
zero_code, zero_scale = quantize(np.zeros(65), NF4, 64)
assert np.array_equal(dequantize(zero_code, zero_scale, NF4, 64), np.zeros(65))
assert np.array_equal(quantize(np.array([-.4, .2]), NF4)[0], np.argmin(abs(np.array([-.4, .2])[:, None] / .4 - NF4), axis=1))
for bad in (np.nan, np.inf):
    try: quantize(np.array([bad]), NF4)
    except ValueError: pass
    else: raise AssertionError('Se aceptó un peso no finito')
for bad_block in (0, -1):
    try: quantize(np.array([0.]), NF4, bad_block)
    except ValueError: pass
    else: raise AssertionError('Se aceptó un bloque inválido')

train = W[:256]; test = W[256:]
train_scales = np.repeat([np.max(abs(train[i:i+64])) for i in range(0, len(train), 64)], 64)
calibration = train / train_scales
centers = lloyd_max(calibration)
results = {}
for name, levels in [('NF4', NF4), ('INT4 simétrico', INT4), ('FP4', FP4), ('Lloyd-Max calibrado', centers)]:
    q, s = quantize(test, levels, 64)
    results[name] = mse(test, dequantize(q, s, levels, 64))
q, scales = quantize(test, NF4, 64)
packed, means, factors = double_quantize(scales)
recovered = double_dequantize(packed, means, factors)
assert np.max(abs(recovered - scales)) <= (factors.max() / 2 + 1e-15)
double_error = mse(test, dequantize(q, recovered, NF4, 64))
print('NF4 desde cuantiles, error máximo frente a tabla publicada:', float(np.max(abs(DERIVED - CANONICAL))))
print('MSE en 256 pesos reservados:', results)
print('MSE NF4 con doble cuantización didáctica:', double_error)
print('Escalas originales:', scales, 'reconstruidas:', recovered)
print('Los índices usan uint8 en este ejemplo: el empaquetado real en 4 bits no está implementado.')
