"""Herramientas de diagnóstico: oráculo determinista y BH sobre una familia fija."""
import numpy as np

def ddmin(changes, test):
    cache = {}
    def fails(xs):
        key = tuple(sorted(xs))
        if key not in cache:
            cache[key] = bool(test(key))
        return cache[key]
    c = list(changes)
    if len(set(c)) != len(c) or not fails(c):
        raise ValueError('se requiere un conjunto único y fallido')
    if fails([]):
        return [], len(cache)
    n = 2
    while len(c) >= 2:
        size = (len(c) + n - 1) // n
        reduced = False
        for start in range(0, len(c), size):
            part = c[start:start + size]
            rest = [x for x in c if x not in part]
            if fails(rest):
                c, n, reduced = rest, max(2, n - 1), True
                break
            if fails(part):
                c, n, reduced = part, 2, True
                break
        if not reduced:
            if n >= len(c):
                break
            n = min(len(c), 2 * n)
    return c, len(cache)

def bh(pvalues):
    p = np.asarray(pvalues, dtype=float)
    if p.ndim != 1 or np.any(~np.isfinite(p)) or np.any((p < 0) | (p > 1)):
        raise ValueError('valores p inválidos')
    order = np.argsort(p)
    q = np.empty(len(p))
    running = 1.
    for rank in range(len(p), 0, -1):
        i = order[rank - 1]
        running = min(running, p[i] * len(p) / rank)
        q[i] = running
    return q
