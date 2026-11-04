"""Comprobaciones de un pipeline ya construido, sin descargar ni entrenar."""
import hashlib
import json
from pathlib import Path

import numpy as np
from tokenizers import Tokenizer
from data_pipeline import ROOT, WindowSampler, dtype_for_max_id, sha256_file

manifest = json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))
tok_meta = manifest['tokenizer']
assert sha256_file(ROOT / tok_meta['path']) == tok_meta['sha256']
tokenizer = Tokenizer.from_file(str(ROOT / tok_meta['path']))
assert tokenizer.get_vocab_size() == tok_meta['vocab_size']
assert tok_meta['eot_id'] == tok_meta['vocab_size']
assert tok_meta['ordinary_vocab_size'] == tok_meta['vocab_size']
assert tok_meta['model_vocab_size'] == tok_meta['eot_id'] + 1
assert tok_meta['max_token_id'] == tok_meta['eot_id']
assert dtype_for_max_id(65535) == '<u2' and dtype_for_max_id(65536) == '<u4'
assert dtype_for_max_id(tok_meta['eot_id']) == manifest['dtype']
try:
    dtype_for_max_id(2**32)
except ValueError:
    pass
else:
    raise AssertionError('uint32 debe rechazar overflow')

by_split = {'train': set(), 'validation': set()}
total_docs = total_tokens = 0
for group, info in manifest['groups'].items():
    split = group.split('/')[1]
    data = []
    for shard in info['shards']:
        path = ROOT / shard['path']
        assert sha256_file(path) == shard['sha256']
        array = np.fromfile(path, dtype=np.dtype(manifest['dtype']))
        assert len(array) == shard['tokens']
        data.extend(int(x) for x in array)
        total_tokens += len(array)
    docs, previous = [], 0
    for i, value in enumerate(data):
        if value == tok_meta['eot_id']:
            docs.append(tokenizer.decode(data[previous:i], skip_special_tokens=False))
            previous = i + 1
        else:
            assert 0 <= value < tok_meta['vocab_size']
    assert previous == len(data)
    assert len(docs) == info['documents']
    assert sum(len(d.encode('utf-8')) for d in docs) == info['bytes']
    for text in docs:
        digest = hashlib.sha256(text.encode('utf-8')).digest()
        threshold = manifest['split']['validation_per_thousand']
        actual = 'validation' if int.from_bytes(digest[:8], 'big') % 1000 < threshold else 'train'
        assert actual == split
        by_split[split].add(digest)
    if split == 'validation':
        path = ROOT / info['validation_jsonl']
        assert sha256_file(path) == info['validation_sha256']
        rows = [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines()]
        assert [r['text'] for r in rows] == docs
        assert all(r['sha256'] == hashlib.sha256(r['text'].encode('utf-8')).hexdigest() for r in rows)
    total_docs += len(docs)
assert by_split['train'].isdisjoint(by_split['validation'])

sampler = WindowSampler(ROOT, 'tiny/train', length=32, seed=2007)
assert sampler.total == sum(max(0, s['tokens'] - 32) for s in manifest['groups']['tiny/train']['shards'])
for step in range(5):
    for micro in range(3):
        x, y = sampler.batch(step, micro, 8)
        assert x.shape == y.shape == (8, 32)
        assert np.array_equal(x[:, 1:], y[:, :-1])
        assert np.array_equal(x, sampler.batch(step, micro, 8)[0])
assert not np.array_equal(sampler.batch(1, 0, 8)[0], sampler.batch(1, 1, 8)[0])
state = sampler.checkpoint(next_step=3, next_micro=2)
sampler2 = WindowSampler(ROOT, 'tiny/train', length=32, seed=2007)
sampler2.validate_checkpoint(state)
assert all(np.array_equal(a, b) for a, b in zip(sampler.batch(3, 2, 8), sampler2.batch(3, 2, 8)))
for bad in (dict(state, seed=2008), dict(state, length=33), dict(state, manifest_sha256='bad')):
    try:
        sampler2.validate_checkpoint(bad)
    except ValueError:
        pass
    else:
        raise AssertionError('Checkpoint incompatible aceptado')
print('QA: documentos', total_docs, 'tokens', total_tokens,
      'entrenamiento y validación disjuntos por texto, EOT y UTF-8 recuperados')
print('QA: hashes, límites uint16/uint32, ventanas y reanudación por paso y micro-lote correctos')
