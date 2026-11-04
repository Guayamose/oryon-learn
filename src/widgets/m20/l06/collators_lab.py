"""Collators didácticos, autocontenidos y reproducibles para Pyodide."""
import random

# Los IDs negativos representan controles que nunca provienen de texto ordinario.
MASK, PAD, IGNORE = -1, -2, -100
PRE, SUF, MID, EOT = -3, -4, -5, -6
SENTINEL_BASE = -1000


def mlm(tokens, rng, rate=0.15, vocab=range(256), special=(PAD,)):
    """Bernoulli por posición ordinaria; loss solo en posiciones seleccionadas."""
    if not 0 <= rate <= 1:
        raise ValueError('tasa fuera de [0, 1]')
    vocab = tuple(vocab)
    if not vocab or any(x < 0 for x in vocab):
        raise ValueError('el vocabulario ordinario debe ser no vacío y no negativo')
    output, labels, decisions = list(tokens), [IGNORE] * len(tokens), []
    for i, token in enumerate(tokens):
        if token in special or token < 0 or rng.random() >= rate:
            continue
        labels[i] = token
        u = rng.random()
        if u < .8:
            output[i], action = MASK, 'mask'
        elif u < .9:
            output[i], action = rng.choice(vocab), 'random'
        else:
            action = 'unchanged'
        decisions.append((i, action))
    return output, labels, decisions


def restore_mlm(corrupted, labels):
    if len(corrupted) != len(labels):
        raise ValueError('longitudes distintas')
    return [original if original != IGNORE else token
            for token, original in zip(corrupted, labels)]


def composition(total, parts, rng):
    """Composición positiva uniforme: fronteras escogidas sin repetición."""
    if not 1 <= parts <= total:
        raise ValueError('composición imposible')
    cuts = [0] + sorted(rng.sample(range(1, total), parts - 1)) + [total]
    return [b - a for a, b in zip(cuts, cuts[1:])]


def span_corrupt(tokens, rng, rate=.15, mean_span=3):
    """Alterna segmentos limpios y corruptos; termina en un segmento corrupto."""
    if not 0 <= rate <= 1 or mean_span <= 0:
        raise ValueError('parámetros no válidos')
    if any(t < 0 for t in tokens):
        raise ValueError('se esperan IDs ordinarios no negativos')
    n = len(tokens)
    if n < 2 or rate == 0:
        return list(tokens), [], []
    n_noise = max(1, min(n - 1, round(n * rate)))
    n_spans = max(1, min(n_noise, n - n_noise, round(n_noise / mean_span)))
    clean = composition(n - n_noise, n_spans, rng)
    noise = composition(n_noise, n_spans, rng)
    source, target, bounds = [], [], []
    cursor = 0
    for k, (a, b) in enumerate(zip(clean, noise)):
        source.extend(tokens[cursor:cursor+a])
        cursor += a
        sentinel = SENTINEL_BASE - k
        source.append(sentinel)
        target.extend([sentinel, *tokens[cursor:cursor+b]])
        bounds.append((cursor, cursor+b))
        cursor += b
    # La tabla 3 del paper termina el objetivo con otro centinela.
    target.append(SENTINEL_BASE - n_spans)
    return source, target, bounds


def restore_spans(source, target):
    """Sustituye cada centinela de entrada por su tramo objetivo asociado."""
    spans, i, expected = {}, 0, SENTINEL_BASE
    while i < len(target):
        sentinel = target[i]
        if sentinel != expected:
            raise ValueError('centinelas del objetivo fuera de orden')
        i += 1
        if i == len(target):
            break
        j = i
        while j < len(target) and target[j] >= 0:
            j += 1
        if j == i:
            raise ValueError('tramo vacío')
        spans[sentinel] = target[i:j]
        expected -= 1
        i = j
    else:
        if target:
            raise ValueError('falta centinela final')
    result, seen = [], []
    for token in source:
        if token in spans:
            result.extend(spans[token])
            seen.append(token)
        elif token < 0:
            raise ValueError('centinela desconocido')
        else:
            result.append(token)
    if seen != list(spans):
        raise ValueError('centinelas de entrada no coinciden')
    return result


def fim(doc, rng, rate=.5, mode='PSM'):
    """Texto a escala de documento; UTF-8 de cada fragmento por separado."""
    if not 0 <= rate <= 1 or mode not in ('PSM', 'SPM'):
        raise ValueError('tasa o modo inválido')
    if rng.random() >= rate:
        return {'mode': 'AR', 'ids': list(doc.encode('utf-8')) + [EOT]}
    a, b = sorted((rng.randrange(len(doc) + 1), rng.randrange(len(doc) + 1)))
    p, m, s = (list(part.encode('utf-8')) for part in (doc[:a], doc[a:b], doc[b:]))
    if mode == 'PSM':
        ids = [PRE, *p, SUF, *s, MID, *m, EOT]
    else:
        ids = [PRE, SUF, *s, MID, *p, *m, EOT]
    # En SPM no hay frontera en la secuencia entre prefix y middle.
    return {'mode': mode, 'ids': ids, 'prefix_bytes': len(p)}


def restore_fim(example):
    mode, ids = example['mode'], example['ids']
    if not ids or ids[-1] != EOT:
        raise ValueError('falta fin de documento')
    if mode == 'AR':
        return bytes(ids[:-1]).decode('utf-8')
    if mode not in ('PSM', 'SPM') or ids[0] != PRE:
        raise ValueError('formato inválido')
    s, m = ids.index(SUF), ids.index(MID)
    if not 0 < s < m < len(ids)-1:
        raise ValueError('marcadores fuera de orden')
    if mode == 'PSM':
        prefix, suffix, middle = ids[1:s], ids[s+1:m], ids[m+1:-1]
    else:
        if s != 1:
            raise ValueError('SPM exige PRE seguido de SUF')
        # La frontera no es necesaria para reconstruir prefix+middle+suffix.
        # Se conserva cuando también se desea recuperar qué parte era middle.
        size = example.get('prefix_bytes', 0)
        joined = ids[m+1:-1]
        if not 0 <= size <= len(joined):
            raise ValueError('longitud de prefijo inválida')
        prefix, suffix, middle = joined[:size], ids[s+1:m], joined[size:]
    return bytes(prefix + middle + suffix).decode('utf-8')
