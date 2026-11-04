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


# Segunda parte: validación con rangos y expresión regular reales de cl100k_base.
import hashlib
import json
import os
import platform
import tarfile
import urllib.request
from importlib.metadata import version
from pathlib import Path
import regex
import tiktoken
from tokenizers import Tokenizer, models, trainers, pre_tokenizers, decoders

URL = 'https://dl.fbaipublicfiles.com/nllb/flores200_dataset.tar.gz'
EXPECTED_SHA = 'b8b0b76783024b85797e5cc75064eb83fc5288b41e9654dabc7be6ae944011f6'
LANGS = ('eng_Latn', 'spa_Latn', 'zho_Hans', 'arb_Arab', 'hin_Deva')
QUICK = os.environ.get('ORYON_QUICK') == '1'
LIMIT = int(os.environ.get('ORYON_LIMIT', 256 if QUICK else 1012))
TRAIN_LIMIT = int(os.environ.get('ORYON_TRAIN_LIMIT', 64 if QUICK else 997))
VOCAB_SIZE = int(os.environ.get('ORYON_BPE_VOCAB', 384 if QUICK else 512))
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './bpe-validation-output'))
OUT.mkdir(parents=True, exist_ok=True)
ARCHIVE = Path(os.environ.get('ORYON_FLORES_ARCHIVE', str(OUT / 'flores200_dataset.tar.gz')))
if not ARCHIVE.exists():
    ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
    urllib.request.urlretrieve(URL, ARCHIVE)
with ARCHIVE.open('rb') as f:
    sha = hashlib.file_digest(f, 'sha256').hexdigest()
assert sha == EXPECTED_SHA, 'El hash del corpus no coincide con la versión declarada'
assert LIMIT > 0 and TRAIN_LIMIT > 0 and VOCAB_SIZE >= 256
with tarfile.open(ARCHIVE, 'r:gz') as archive:
    data = {lang: archive.extractfile(f'./flores200_dataset/devtest/{lang}.devtest')
            .read().decode('utf-8').splitlines()[:LIMIT] for lang in LANGS}
    train_rows = archive.extractfile('./flores200_dataset/dev/spa_Latn.dev').read().decode('utf-8').splitlines()[:TRAIN_LIMIT]
assert all(len(data[lang]) == min(LIMIT, 1012) for lang in LANGS)
assert len(train_rows) == min(TRAIN_LIMIT, 997)

reference = tiktoken.get_encoding('cl100k_base')
# Atributos internos: se fijan la versión y el hash de toda la tabla usada.
ranks = reference._mergeable_ranks
pattern = reference._pat_str
splitter = regex.compile(pattern)
rank_hash = hashlib.sha256()
for piece, rank in sorted(ranks.items(), key=lambda item: item[1]):
    rank_hash.update(rank.to_bytes(4, 'big'))
    rank_hash.update(len(piece).to_bytes(4, 'big'))
    rank_hash.update(piece)
assert all(bytes([i]) in ranks for i in range(256))


def encode_cl100k(text):
    """BPE por rango mínimo y posición izquierda; especiales son texto ordinario."""
    output = []
    pieces = [match.group() for match in splitter.finditer(text)]
    if ''.join(pieces) != text:
        raise ValueError('El patrón no cubre la entrada')
    for piece in pieces:
        symbols = [bytes([byte]) for byte in piece.encode('utf-8')]
        while len(symbols) > 1:
            candidates = [(ranks[symbols[i] + symbols[i + 1]], i)
                          for i in range(len(symbols) - 1)
                          if symbols[i] + symbols[i + 1] in ranks]
            if not candidates:
                break
            _, i = min(candidates)
            symbols[i:i + 2] = [symbols[i] + symbols[i + 1]]
        output.extend(ranks[symbol] for symbol in symbols)
    return output


edge_cases = ['', 'aaa', 'dog. dog! dog?', "I'm 1234567\n café é e\u0301 😀",
              'texto literal <|endoftext|> y <|fim_prefix|>', ' ' * 20]
edge_checks = 0
for text in edge_cases:
    own = encode_cl100k(text)
    assert own == reference.encode_ordinary(text)
    assert b''.join(reference.decode_single_token_bytes(i) for i in own) == text.encode('utf-8')
    edge_checks += 1
examples = []
print('Patrón cl100k:', pattern, flush=True)
for text in ('dog', ' dog', 'dog.', 'dog!', 'dog?', '1234567'):
    fragments = [match.group() for match in splitter.finditer(text)]
    ids = encode_cl100k(text)
    assert ids == reference.encode_ordinary(text)
    examples.append({'text': text, 'fragments': fragments, 'token_ids': ids})
    print('cl100k', repr(text), '| fragmentos', fragments, '| IDs', ids, flush=True)
document_count = token_count = byte_count = 0
for lang, rows in data.items():
    for text in rows:
        own = encode_cl100k(text)
        expected = reference.encode_ordinary(text)
        if own != expected:
            raise AssertionError(f'Diferencia en {lang}, entrada {document_count}')
        recovered = b''.join(reference.decode_single_token_bytes(i) for i in own)
        assert recovered == text.encode('utf-8')
        document_count += 1
        token_count += len(own)
        byte_count += len(recovered)
print('cl100k: documentos idénticos', document_count, 'casos adicionales', edge_checks,
      'tokens', token_count, 'bytes', byte_count, flush=True)

# Las dos variantes propias comparten fragmentos, conteos solapados y desempate.
train_text = '\n'.join(train_rows)
started = time.perf_counter()
vocab_slow, merges_slow, hist_slow = train(train_text, VOCAB_SIZE, incremental=False)
slow_seconds = time.perf_counter() - started
started = time.perf_counter()
vocab_fast, merges_fast, hist_fast = train(train_text, VOCAB_SIZE, incremental=True)
fast_seconds = time.perf_counter() - started
assert vocab_slow == vocab_fast and merges_slow == merges_fast and hist_slow == hist_fast
print('BPE propio: fusiones idénticas', len(merges_fast),
      'cociente tiempo incremental/completo', round(fast_seconds / slow_seconds, 3), flush=True)

# HF recibe exactamente los mismos fragmentos del pretokenizador didáctico.
hf = Tokenizer(models.BPE())
hf.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False, use_regex=False)
hf.decoder = decoders.ByteLevel()
trainer = trainers.BpeTrainer(vocab_size=VOCAB_SIZE, initial_alphabet=pre_tokenizers.ByteLevel.alphabet(),
                              min_frequency=1, show_progress=False)
started = time.perf_counter()
hf.train_from_iterator(pretokenize(train_text), trainer=trainer)
hf_seconds = time.perf_counter() - started
test_spanish = data['spa_Latn']
own_lengths, hf_lengths, bytes_per_line = [], [], []
for text in test_spanish:
    own_ids = encode(text, merges_fast)
    assert decode(own_ids, vocab_fast) == text
    fragments = pretokenize(text)
    hf_ids = [i for fragment in fragments for i in hf.encode(fragment, add_special_tokens=False).ids]
    assert hf.decode(hf_ids, skip_special_tokens=False) == text
    own_lengths.append(len(own_ids))
    hf_lengths.append(len(hf_ids))
    bytes_per_line.append(len(text.encode('utf-8')))
assert sum(own_lengths) and sum(hf_lengths)
print('Retenido español: frases', len(test_spanish), '| bytes', sum(bytes_per_line),
      '| tokens propio/HF', sum(own_lengths), sum(hf_lengths), flush=True)
print('Vocabulario propio/HF:', len(vocab_fast), hf.get_vocab_size(),
      '| tiempo relativo HF/recuento completo:', round(hf_seconds / slow_seconds, 3), flush=True)

report = {'source': URL, 'dataset_sha256': sha, 'license': 'CC BY-SA 4.0',
          'evaluation_split': 'devtest', 'languages': LANGS,
          'selection': 'primeras líneas, alineadas por índice',
          'documents_each_language': {k: len(v) for k, v in data.items()},
          'training_split': 'dev, solo español', 'training_documents': len(train_rows),
          'training_bytes': len(train_text.encode('utf-8')), 'quick': QUICK,
          'python': platform.python_version(),
          'versions': {'tiktoken': version('tiktoken'), 'regex': version('regex'), 'tokenizers': version('tokenizers')},
          'cl100k': {'documents_checked': document_count, 'extra_cases': edge_checks,
                     'tokens_checked': token_count, 'bytes_checked': byte_count,
                     'mergeable_ranks_sha256': rank_hash.hexdigest(), 'pattern': pattern,
                     'examples': examples, 'special_policy': 'texto ordinario, encode_ordinary'},
          'training': {'requested_vocab': VOCAB_SIZE, 'own_vocab': len(vocab_fast),
                       'hf_vocab': hf.get_vocab_size(), 'merges': len(merges_fast),
                       'own_algorithms_equal': True, 'incremental_over_naive': fast_seconds / slow_seconds,
                       'hf_over_naive': hf_seconds / slow_seconds,
                       'implementation_note': 'HF y propia tienen pretokenización idéntica, pero pueden diferir en desempates y reglas de entrenamiento',
                       'heldout_spanish_documents': len(test_spanish), 'heldout_bytes': sum(bytes_per_line),
                       'own_tokens': sum(own_lengths), 'hf_tokens': sum(hf_lengths),
                       'own_bytes_per_token': sum(bytes_per_line) / sum(own_lengths),
                       'hf_bytes_per_token': sum(bytes_per_line) / sum(hf_lengths)}}
with (OUT / 'validation-report.json').open('w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print('Informe:', OUT / 'validation-report.json', flush=True)


