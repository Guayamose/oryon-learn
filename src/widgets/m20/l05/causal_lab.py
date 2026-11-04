"""Pérdida causal y gradientes, con máscaras y normalización explícitas."""
import math
import numpy as np


def causal_loss(logits, tokens, loss_mask, doc_ids=None, isolate=False, n_global=None):
    logits = np.asarray(logits, dtype=np.float64)
    tokens = np.asarray(tokens)
    loss_mask = np.asarray(loss_mask, dtype=bool)
    if logits.ndim != 3 or tokens.shape != logits.shape[:2] or loss_mask.shape != tokens.shape:
        raise ValueError('Formas incompatibles')
    if isolate and doc_ids is None:
        raise ValueError('El aislamiento requiere IDs de documento')
    target = tokens[:, 1:]
    valid = loss_mask[:, 1:] & (target != -100)
    if doc_ids is not None:
        doc_ids = np.asarray(doc_ids)
        if doc_ids.shape != tokens.shape:
            raise ValueError('Forma incorrecta de doc_ids')
        valid &= (doc_ids[:, :-1] >= 0) & (doc_ids[:, 1:] >= 0)
        if isolate:
            valid &= doc_ids[:, :-1] == doc_ids[:, 1:]
    count = int(valid.sum())
    denominator = count if n_global is None else int(n_global)
    if denominator <= 0 or denominator < count:
        raise ValueError('El denominador global debe cubrir los tokens válidos')
    vocab = logits.shape[-1]
    if np.any((target[valid] < 0) | (target[valid] >= vocab)):
        raise ValueError('Una etiqueta válida queda fuera del vocabulario')
    shifted = logits[:, :-1, :]
    maximum = shifted.max(axis=-1, keepdims=True)
    logp = shifted - maximum - np.log(np.exp(shifted - maximum).sum(axis=-1, keepdims=True))
    b, t = np.nonzero(valid)
    labels = target[b, t].astype(int)
    loss = -float(logp[b, t, labels].sum()) / denominator
    gradient = np.zeros_like(logits)
    probs = np.exp(logp[b, t])
    probs[np.arange(len(labels)), labels] -= 1
    gradient[b, t] = probs / denominator
    return loss, gradient, count, valid


def causal_attention(x, doc_ids, isolate):
    """Atención causal de juguete; cada fila válida usa solo claves permitidas."""
    x = np.asarray(x, dtype=float)
    docs = np.asarray(doc_ids)
    scores = x @ x.T / math.sqrt(x.shape[1])
    output = np.zeros_like(x)
    for i in range(len(x)):
        if docs[i] < 0:
            continue
        mask = (np.arange(len(x)) <= i) & (docs >= 0)
        if isolate:
            mask &= docs == docs[i]
        selected = scores[i, mask]
        p = np.exp(selected - selected.max())
        p /= p.sum()
        output[i] = p @ x[mask]
    return output


rng = np.random.default_rng(2005)
# ID 3 es EOS en ambos documentos; -100 marca la posición de relleno.
tokens = np.array([[1, 2, 3, 1, 3, -100]])
docs = np.array([[0, 0, 0, 1, 1, -1]])
loss_mask = np.array([[1, 1, 1, 1, 1, 0]], dtype=bool)
logits = rng.normal(size=(1, 6, 5))
packed, grad, n_packed, selected = causal_loss(logits, tokens, loss_mask, docs, isolate=True)
stream, _, n_stream, stream_mask = causal_loss(logits, tokens, loss_mask, docs, isolate=False)
assert n_packed == 3 and selected.tolist() == [[True, True, False, True, False]]
assert n_stream == 4 and stream_mask.tolist() == [[True, True, True, True, False]]
assert np.all(grad[:, -1] == 0)
prompt_mask = loss_mask.copy(); prompt_mask[0, 1] = False
assert causal_loss(logits, tokens, prompt_mask, docs, isolate=True)[2] == 2
empty_mask = np.zeros_like(loss_mask)
empty_loss, empty_grad, empty_count, _ = causal_loss(logits, tokens, empty_mask, docs, n_global=4)
assert empty_loss == 0 and empty_count == 0 and not np.any(empty_grad)
try:
    causal_loss(logits, tokens, empty_mask, docs)
except ValueError:
    pass
else:
    raise AssertionError('No existe una media con cero tokens')
eps = 1e-5
for index in np.ndindex(logits.shape):
    delta = np.zeros_like(logits)
    delta[index] = eps
    plus = causal_loss(logits + delta, tokens, loss_mask, docs, isolate=True)[0]
    minus = causal_loss(logits - delta, tokens, loss_mask, docs, isolate=True)[0]
    assert abs((plus - minus) / (2 * eps) - grad[index]) < 1e-9
print('Tokens puntuados: aislado', n_packed, '| flujo', n_stream,
      '| máscara aislada', selected.astype(int).tolist())
print('Pérdida aislada:', round(packed, 6), '| flujo:', round(stream, 6))

x = rng.normal(size=(6, 4))
original = causal_attention(x, docs[0], isolate=True)
future_changed = x.copy(); future_changed[3:] += 20
assert np.allclose(original[:3], causal_attention(future_changed, docs[0], True)[:3], atol=1e-12)
other_doc_changed = x.copy(); other_doc_changed[:3] += 20
isolated_delta = np.max(np.abs(original[3:5] - causal_attention(other_doc_changed, docs[0], True)[3:5]))
stream_delta = np.max(np.abs(causal_attention(x, docs[0], False)[3:5] - causal_attention(other_doc_changed, docs[0], False)[3:5]))
assert isolated_delta < 1e-12 and stream_delta > 1e-6
print('Atención: diferencia tras cambiar documento previo, aislado', round(isolated_delta, 6),
      '| flujo', round(stream_delta, 6))

theta = math.log(4)
def bernoulli(labels, theta):
    p = 1 / (1 + math.exp(-theta))
    losses = [-math.log(p if y else 1-p) for y in labels]
    return sum(losses), sum(p-y for y in labels)

left = bernoulli([1], theta)
right = bernoulli([0, 0, 0], theta)
wrong_loss = (left[0] + right[0] / 3) / 2
wrong_grad = (left[1] + right[1] / 3) / 2
correct_loss = (left[0] + right[0]) / 4
correct_grad = (left[1] + right[1]) / 4
joined = bernoulli([1, 0, 0, 0], theta)
micro_a = np.tile(np.array([0., theta]), (1, 2, 1))
micro_b = np.tile(np.array([0., theta]), (1, 4, 1))
loss_a, grad_a, count_a, _ = causal_loss(micro_a, np.array([[0, 1]]), np.ones((1, 2), bool), n_global=4)
loss_b, grad_b, count_b, _ = causal_loss(micro_b, np.array([[0, 0, 0, 0]]), np.ones((1, 4), bool), n_global=4)
assert count_a == 1 and count_b == 3
assert abs(loss_a + loss_b - correct_loss) < 1e-12
assert abs(grad_a[..., 1].sum() + grad_b[..., 1].sum() - correct_grad) < 1e-12
numeric = (bernoulli([1, 0, 0, 0], theta + eps)[0] - bernoulli([1, 0, 0, 0], theta - eps)[0]) / (8*eps)
assert abs(joined[0] / 4 - correct_loss) < 1e-12
assert abs(joined[1] / 4 - correct_grad) < 1e-12
assert abs(numeric - correct_grad) < 1e-10
print('Media de medias: pérdida', round(wrong_loss, 6), 'gradiente', round(wrong_grad, 6))
print('Media por token: pérdida', round(correct_loss, 6), 'gradiente', round(correct_grad, 6))
