# %% MLM
import random

original = [PAD, 0, 1, 2, 3, 4, 5, PAD]
for seed in range(100):
    corrupted, labels, decisions = mlm(original, random.Random(seed), rate=.75, vocab=range(8))
    assert restore_mlm(corrupted, labels) == original
    assert labels[0] == labels[-1] == IGNORE
    assert {i for i, _ in decisions} == {i for i, value in enumerate(labels) if value != IGNORE}
    assert original == [PAD, 0, 1, 2, 3, 4, 5, PAD]
assert mlm([1, 2], random.Random(1), rate=0)[1] == [IGNORE, IGNORE]
assert mlm([1, 2], random.Random(1), rate=1)[1] == [1, 2]

# Medimos ramas elegidas, no cambios visibles: el token aleatorio puede coincidir.
rng = random.Random(2026)
_, labels, decisions = mlm([17] * 100000, rng, vocab=range(32))
counts = {name: sum(a == name for _, a in decisions) for name in ('mask', 'random', 'unchanged')}
total = len(decisions)
assert abs(total / 100000 - .15) < .01
assert all(abs(counts[name] / total - target) < .02
           for name, target in [('mask', .8), ('random', .1), ('unchanged', .1)])
print('MLM: seleccionados', total, 'ramas', counts)

# %% SPAN
for n in range(0, 100):
    original = list(range(n))
    for seed in range(5):
        source, target, bounds = span_corrupt(original, random.Random(seed))
        assert restore_spans(source, target) == original
        assert all(a < b for a, b in bounds)
        assert all(bounds[i][1] < bounds[i+1][0] for i in range(len(bounds)-1))
        assert len(target) == (sum(b-a for a, b in bounds) + len(bounds) + bool(bounds))
        assert len(source) == n - sum(b-a for a, b in bounds) + len(bounds)
        assert original == list(range(n))
source, target, bounds = span_corrupt(list(range(512)), random.Random(2026))
print('Spans: entrada original 512, corruptos', sum(b-a for a, b in bounds),
      'tramos', len(bounds), 'entrada', len(source), 'objetivo', len(target))
assert (sum(b-a for a, b in bounds), len(bounds), len(source), len(target)) == (77, 26, 461, 104)
for invalid in ([SENTINEL_BASE, 1], [SENTINEL_BASE, 1, SENTINEL_BASE-2],
                [SENTINEL_BASE, SENTINEL_BASE-1]):
    try:
        restore_spans([SENTINEL_BASE], invalid)
    except ValueError:
        pass
    else:
        raise AssertionError('objetivo inválido aceptado')

# %% FIM
documents = ['', 'a', 'café 🧠\nπ', '<pre> no es control', 'def suma(a, b):\n    return a + b\n']
for doc in documents:
    for seed in range(60):
        for mode in ('PSM', 'SPM'):
            encoded = fim(doc, random.Random(seed), rate=1, mode=mode)
            assert restore_fim(encoded) == doc
            if mode == 'SPM':
                assert restore_fim({'mode': mode, 'ids': encoded['ids']}) == doc
            assert encoded['ids'].count(PRE) == encoded['ids'].count(SUF) == encoded['ids'].count(MID) == 1
        plain = fim(doc, random.Random(seed), rate=0, mode='PSM')
        assert plain['mode'] == 'AR' and restore_fim(plain) == doc

# El mismo SPM puede corresponder a dos particiones distintas del mismo documento.
spm_a = {'mode': 'SPM', 'ids': [PRE, SUF, ord('x'), MID, ord('a'), ord('b'), EOT], 'prefix_bytes': 0}
spm_b = dict(spm_a, prefix_bytes=1)
assert restore_fim(spm_a) == 'abx' and restore_fim(spm_b) == 'abx'
# La secuencia y el texto completo son idénticos, pero difiere qué parte falta.
assert spm_a['ids'] == spm_b['ids'] and spm_a['prefix_bytes'] != spm_b['prefix_bytes']

rng = random.Random(2026)
transformed = sum(fim('café', rng, rate=.5, mode='PSM')['mode'] != 'AR' for _ in range(10000))
assert abs(transformed / 10000 - .5) < .02
print('FIM: documentos transformados', transformed, 'de 10000')
print('Round-trip probado para AR, PSM y SPM, incluidos UTF-8 y marcadores literales')
