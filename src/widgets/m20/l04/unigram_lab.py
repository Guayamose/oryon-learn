"""Unigram por caminos: Viterbi, forward-backward, EM y poda explícita."""
from collections import Counter
import itertools
import math
import random


def logsumexp(values):
    values = list(values)
    if not values:
        return -math.inf
    largest = max(values)
    if largest == -math.inf:
        return -math.inf
    return largest + math.log(sum(math.exp(v - largest) for v in values))


def lattice(text, probabilities):
    if any(not token or p <= 0 or not math.isfinite(p) for token, p in probabilities.items()):
        raise ValueError('Cada token debe ser no vacío y tener probabilidad positiva finita')
    if not math.isclose(sum(probabilities.values()), 1.0, rel_tol=1e-10, abs_tol=1e-12):
        raise ValueError('Las probabilidades deben sumar uno')
    entries = sorted(probabilities)
    return [[(i + len(token), token, math.log(probabilities[token]))
             for token in entries if text.startswith(token, i)] for i in range(len(text))]


def forward_backward(text, probabilities):
    edges = lattice(text, probabilities)
    length = len(text)
    forward = [-math.inf] * (length + 1)
    forward[0] = 0.0
    for i in range(length):
        for j, token, lp in edges[i]:
            forward[j] = logsumexp((forward[j], forward[i] + lp))
    backward = [-math.inf] * (length + 1)
    backward[length] = 0.0
    for i in range(length - 1, -1, -1):
        backward[i] = logsumexp(lp + backward[j] for j, token, lp in edges[i])
    if forward[length] == -math.inf:
        raise ValueError('La palabra no tiene segmentación con este vocabulario')
    counts = Counter()
    for i in range(length):
        for j, token, lp in edges[i]:
            counts[token] += math.exp(forward[i] + lp + backward[j] - forward[length])
    return forward[length], counts, forward, backward


def viterbi(text, probabilities):
    edges = lattice(text, probabilities)
    scores = [-math.inf] * (len(text) + 1)
    paths = [None] * (len(text) + 1)
    scores[0], paths[0] = 0.0, ()
    for i in range(len(text)):
        if paths[i] is None:
            continue
        for j, token, lp in edges[i]:
            candidate, path = scores[i] + lp, paths[i] + (token,)
            if candidate > scores[j] or (candidate == scores[j] and (paths[j] is None or path < paths[j])):
                scores[j], paths[j] = candidate, path
    if paths[-1] is None:
        raise ValueError('La palabra no tiene segmentación con este vocabulario')
    return list(paths[-1]), scores[-1]


def corpus_log_likelihood(words, probabilities):
    return math.fsum(weight * forward_backward(word, probabilities)[0] for word, weight in words.items())


def em_step(words, probabilities):
    expected = Counter()
    for word, weight in words.items():
        _, counts, _, _ = forward_backward(word, probabilities)
        for token, count in counts.items():
            expected[token] += weight * count
    total = sum(expected.values())
    if total <= 0:
        raise ValueError('No hay tokens observados en el corpus')
    return {token: expected[token] / total for token in probabilities if expected[token] > 0}


def prune_one(words, probabilities, protected):
    before = corpus_log_likelihood(words, probabilities)
    candidates = []
    for token, p in probabilities.items():
        if token in protected or p >= 1:
            continue
        trial = {s: q / (1 - p) for s, q in probabilities.items() if s != token}
        try:
            after = corpus_log_likelihood(words, trial)
        except ValueError:
            continue
        candidates.append((before - after, token, trial))
    if not candidates:
        raise ValueError('No hay candidato de poda sin perder cobertura')
    loss, token, trial = min(candidates, key=lambda item: (item[0], item[1]))
    return token, loss, trial


def sample(text, probabilities, alpha, randomizer):
    if alpha < 0 or not math.isfinite(alpha):
        raise ValueError('α debe ser finito y no negativo')
    edges = lattice(text, probabilities)
    backward = [-math.inf] * (len(text) + 1)
    backward[-1] = 0.0
    for i in range(len(text) - 1, -1, -1):
        backward[i] = logsumexp(alpha * lp + backward[j] for j, token, lp in edges[i])
    if backward[0] == -math.inf:
        raise ValueError('La palabra no tiene segmentación con este vocabulario')
    result, i = [], 0
    while i < len(text):
        options = [(j, token, math.exp(alpha * lp + backward[j] - backward[i]))
                   for j, token, lp in edges[i] if backward[j] > -math.inf]
        draw, accumulated = randomizer.random(), 0.0
        for j, token, p in options:
            accumulated += p
            if draw < accumulated:
                break
        result.append(token)
        i = j
    return result


toy = {'a': .20, 'b': .10, 'ab': .25, 'ba': .15, 'aba': .20, 'c': .10}
score, counts, _, _ = forward_backward('aba', toy)
enumerated = [(['aba'], .20), (['ab', 'a'], .05), (['a', 'ba'], .03), (['a', 'b', 'a'], .004)]
assert math.isclose(math.exp(score), sum(p for _, p in enumerated), abs_tol=1e-12)
best, best_log = viterbi('aba', toy)
assert best == ['aba'] and math.isclose(math.exp(best_log), .2)
assert math.isclose(counts['a'], .088 / .284) and math.isclose(counts['aba'], .2 / .284)
assert sample('', toy, 0, random.Random(1)) == []
for alpha, expected in ((0, .25), (1, .20 / .284)):
    generator = random.Random(2004)
    draws = Counter(tuple(sample('aba', toy, alpha, generator)) for _ in range(1600))
    assert len(draws) == 4 and abs(draws[('aba',)] / 1600 - expected) < .05
    print('Muestreo α =', alpha, '| frecuencia de [aba]:', round(draws[('aba',)] / 1600, 5),
          '| probabilidad exacta:', round(expected, 6), '| semilla 2004')
try:
    forward_backward('z', toy)
except ValueError:
    pass
else:
    raise AssertionError('Cobertura inexistente')
print('aba: mejor', best, round(math.exp(best_log), 6), '| marginal', round(math.exp(score), 6))
print('Esperanzas: a', round(counts['a'], 6), '| aba', round(counts['aba'], 6))

training_text = 'la casa canta la canción. la casa cambia y canta. la canción cambia la casa.'
test_texts = ['la canción canta.', 'la casa cambia.']
words = Counter(pretokenize(training_text))
substring_counts = Counter()
for word, frequency in words.items():
    for start in range(len(word)):
        for end in range(start + 1, min(len(word), start + 4) + 1):
            substring_counts[word[start:end]] += frequency
protected = {char for word in words for char in word}
extras = sorted((s for s in substring_counts if len(s) > 1), key=lambda s: (-substring_counts[s], s))[:20]
initial = {s: float(substring_counts[s]) for s in sorted(protected | set(extras))}
total = sum(initial.values())
model = {s: count / total for s, count in initial.items()}
initial_likelihood = corpus_log_likelihood(words, model)
for _ in range(5):
    updated = em_step(words, model)
    assert protected <= updated.keys()
    assert corpus_log_likelihood(words, updated) >= corpus_log_likelihood(words, model) - 1e-10
    model = updated
em_likelihood = corpus_log_likelihood(words, model)
removed, loss, pruned = prune_one(words, model, protected)
assert protected <= pruned.keys()
assert math.isclose(corpus_log_likelihood(words, pruned), em_likelihood - loss, abs_tol=1e-10)
post_em = em_step(words, pruned)
assert corpus_log_likelihood(words, post_em) >= corpus_log_likelihood(words, pruned) - 1e-10
bpe_vocab, bpe_merges, _ = train(training_text, 256 + len(post_em))
for text in test_texts:
    unigram_tokens = sum(len(viterbi(piece, post_em)[0]) for piece in pretokenize(text))
    bpe_tokens = len(encode(text, bpe_merges))
    assert decode(encode(text, bpe_merges), bpe_vocab) == text
    print('Test:', repr(text), '| Unigram', unigram_tokens, '| BPE', bpe_tokens)
print('Vocabulario inicial/final:', len(initial), len(post_em), '| retirado:', repr(removed))
print('Log-verosimilitud inicial/tras EM/tras poda/tras EM:',
      *(round(v, 6) for v in (initial_likelihood, em_likelihood,
        corpus_log_likelihood(words, pruned), corpus_log_likelihood(words, post_em))))
print('Pérdida al podar:', round(loss, 6), '| caracteres protegidos:', len(protected))
