"""Atención escalada con VJP, filas válidas y máscara booleana fija."""
import numpy as np

def attention_forward(q, k, v, allowed):
    if q.shape[:-2] != k.shape[:-2] or k.shape[:-2] != v.shape[:-2]:
        raise ValueError('Q, K y V necesitan los mismos ejes de lote y cabeza')
    if q.shape[-1] != k.shape[-1] or k.shape[-2] != v.shape[-2]:
        raise ValueError('Dimensiones de clave o valor incompatibles')
    scores = q @ np.swapaxes(k, -1, -2) / np.sqrt(q.shape[-1])
    allowed = np.broadcast_to(np.asarray(allowed, dtype=bool), scores.shape)
    if not np.all(allowed.any(axis=-1)):
        raise ValueError('Cada consulta necesita al menos una clave válida')
    scores = np.where(allowed, scores, -np.inf)
    e = np.exp(scores - scores.max(axis=-1, keepdims=True))
    p = e / e.sum(axis=-1, keepdims=True)
    return p @ v, (q, k, v, p)

def attention_backward(dout, cache):
    q, k, v, p = cache
    dv = np.swapaxes(p, -1, -2) @ dout
    dp = dout @ np.swapaxes(v, -1, -2)
    ds = p * (dp - np.sum(dp * p, axis=-1, keepdims=True))
    scale = np.sqrt(q.shape[-1])
    dq = ds @ k / scale
    dk = np.swapaxes(ds, -1, -2) @ q / scale
    return dq, dk, dv
