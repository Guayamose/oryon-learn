"""BPE didáctico por bytes, con pretokenización explícita y desempate estable."""
from collections import Counter, defaultdict
import heapq
import random
import re
import time


PATTERN = r'\s+|[^\W\d_]+|\d+|_|[^\w\s]'


def pretokenize(text):
    pieces = re.findall(PATTERN, text, flags=re.UNICODE)
    assert ''.join(pieces) == text
    return pieces


def pairs(ids):
    return Counter(zip(ids, ids[1:]))


def merge(ids, pair, new_id):
    out, i = [], 0
    while i < len(ids):
        if i + 1 < len(ids) and (ids[i], ids[i + 1]) == pair:
            out.append(new_id)
            i += 2
        else:
            out.append(ids[i])
            i += 1
    return out


def train(text, vocab_size, incremental=False):
    if vocab_size < 256:
        raise ValueError('El vocabulario debe incluir los 256 bytes')
    weighted = Counter(tuple(piece.encode('utf-8')) for piece in pretokenize(text))
    chunks = [list(chunk) for chunk in weighted]
    weights = list(weighted.values())
    vocab = {i: bytes([i]) for i in range(256)}
    merges, history = [], []
    counts = Counter()
    positions = defaultdict(set)
    for i, chunk in enumerate(chunks):
        for pair, occurrences in pairs(chunk).items():
            counts[pair] += occurrences * weights[i]
            positions[pair].add(i)
    heap = [(-count, *pair) for pair, count in counts.items()]
    heapq.heapify(heap)
    for new_id in range(256, vocab_size):
        if incremental:
            while heap and counts[(heap[0][1], heap[0][2])] != -heap[0][0]:
                heapq.heappop(heap)
            if not heap:
                break
            neg_count, left, right = heapq.heappop(heap)
            pair, count = (left, right), -neg_count
            affected = sorted(positions[pair])
        else:
            counts = Counter()
            for chunk, weight in zip(chunks, weights):
                for pair, occurrences in pairs(chunk).items():
                    counts[pair] += occurrences * weight
            if not counts:
                break
            pair = min(counts, key=lambda p: (-counts[p], p))
            count = counts[pair]
            affected = range(len(chunks))
        substitutions = 0
        for i in affected:
            old = chunks[i]
            new = merge(old, pair, new_id)
            if len(new) == len(old):
                continue
            substitutions += (len(old) - len(new)) * weights[i]
            if incremental:
                before, after = pairs(old), pairs(new)
                for p in set(before) | set(after):
                    counts[p] += (after[p] - before[p]) * weights[i]
                    if after[p]:
                        positions[p].add(i)
                    else:
                        positions[p].discard(i)
                    if counts[p] > 0:
                        heapq.heappush(heap, (-counts[p], *p))
            chunks[i] = new
        assert substitutions > 0 and substitutions <= count
        vocab[new_id] = vocab[pair[0]] + vocab[pair[1]]
        merges.append((pair[0], pair[1], new_id))
        history.append((pair, count, substitutions))
    return vocab, merges, history


def encode(text, merges):
    ranks = {(left, right): (rank, new_id) for rank, (left, right, new_id) in enumerate(merges)}
    output = []
    for piece in pretokenize(text):
        ids = list(piece.encode('utf-8'))
        while True:
            candidates = [pair for pair in pairs(ids) if pair in ranks]
            if not candidates:
                break
            chosen = min(candidates, key=lambda p: ranks[p][0])
            ids = merge(ids, chosen, ranks[chosen][1])
        output.extend(ids)
    return output


def decode(ids, vocab):
    return b''.join(vocab[i] for i in ids).decode('utf-8', errors='strict')


def encode_with_special(text, merges, vocab, special, policy='ordinary'):
    if policy not in ('ordinary', 'reject'):
        raise ValueError('Política desconocida')
    if any(not s for s in special) or len(set(special.values())) != len(special):
        raise ValueError('Marcadores vacíos o IDs especiales repetidos')
    if set(special.values()) & set(vocab):
        raise ValueError('Un ID especial colisiona con el vocabulario ordinario')
    if policy == 'reject' and any(marker in text for marker in special):
        raise ValueError('El texto contiene un marcador reservado')
    return encode(text, merges)


def control_token(marker, special, vocab):
    if marker not in special or not marker or special[marker] in vocab:
        raise ValueError('Marcador no autorizado o ID en conflicto')
    return special[marker]


assert pairs([97, 97, 97])[(97, 97)] == 2
assert merge([97, 97, 97], (97, 97), 256) == [256, 97]
sample = 'aaabdaaabac'
vocab, merges, history = train(sample, 259)
assert [entry[1:] for entry in history] == [(4, 2), (2, 2), (2, 2)]
assert len(encode(sample, merges)) == 5
marker = {'<|endoftext|>': 10000}
literal = 'hola <|endoftext|>'
ordinary = encode_with_special(literal, merges, vocab, marker)
assert 10000 not in ordinary and decode(ordinary, vocab) == literal
assert ordinary + [control_token('<|endoftext|>', marker, vocab)] == ordinary + [10000]
try:
    encode_with_special(literal, merges, vocab, marker, 'reject')
except ValueError:
    pass
else:
    raise AssertionError('El marcador reservado debe rechazarse')
print('Marcador literal reversible; token de control insertado explícitamente')

# El corpus repetido pesa 2 MiB, pero los fragmentos únicos se cuentan con pesos.
sentence = 'El aprendizaje de máquinas y la predicción del lenguaje cambian la ciencia. '
text = (sentence * (2 * 1024 * 1024 // len(sentence.encode('utf-8')) + 1))
print('Corpus generado:', len(text.encode('utf-8')), 'bytes; fragmentos únicos:', len(set(pretokenize(text))))
start = time.perf_counter()
base_vocab, base_merges, base_history = train(text, 288, incremental=False)
base_time = time.perf_counter() - start
start = time.perf_counter()
fast_vocab, fast_merges, fast_history = train(text, 288, incremental=True)
fast_time = time.perf_counter() - start
assert base_merges == fast_merges and base_history == fast_history and base_vocab == fast_vocab
print('Fusiones idénticas:', len(base_merges), '| primeros pares frecuencia/reemplazos:', base_history[:3])
print('Tiempo relativo incremental/recuento completo:', round(fast_time / base_time, 3))
randomizer = random.Random(2003)
for _ in range(300):
    points = []
    for _ in range(randomizer.randrange(20)):
        point = randomizer.randrange(0x110000)
        while 0xD800 <= point <= 0xDFFF:
            point = randomizer.randrange(0x110000)
        points.append(chr(point))
    source = ''.join(points)
    assert decode(encode(source, base_merges), base_vocab) == source
print('300 textos Unicode reproducibles recuperados exactamente; semilla 2003')
