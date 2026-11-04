"""Pipeline de documentos, fragmentos binarios y ventanas reproducibles.

Instalar: pip install datasets tokenizers pyarrow numpy
"""
import hashlib
import json
import os
import time
from collections import deque
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

os.environ['TOKENIZERS_PARALLELISM'] = 'false'
TINY_REV = 'f54c09fd23315a6f9c86f9dc80f725de7d8f9c64'
FINE_REV = '87f09149ef4734204d70ed1d046ddc9ca3f2b8f9'
ROOT = Path(os.environ.get('ORYON_DATA_DIR', './oryon-data'))
LOCAL_PARQUET = os.environ.get('ORYON_LOCAL_PARQUET')
LOCAL_FINE_PARQUET = os.environ.get('ORYON_LOCAL_FINE_PARQUET')
QUICK = os.environ.get('ORYON_QUICK') == '1'
VOCAB_SIZE = int(os.environ.get('ORYON_VOCAB_SIZE', '2048' if QUICK else '16000'))
TINY_DOCS = int(os.environ.get('ORYON_TINY_DOCS', '512' if QUICK else '200000'))
FINE_DOCS = int(os.environ.get('ORYON_FINE_DOCS', '40' if QUICK else '10000'))
TOKENIZER_DOCS = int(os.environ.get('ORYON_TOKENIZER_DOCS', '300' if QUICK else '50000'))
SHARD_TOKENS = int(os.environ.get('ORYON_SHARD_TOKENS', '4096' if QUICK else '2000000'))
WORKERS = int(os.environ.get('ORYON_WORKERS', '2'))
VAL_PER_THOUSAND = int(os.environ.get('ORYON_VAL_PER_THOUSAND', '100' if QUICK else '10'))
MAX_CHARS = 200000


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def digest_text(text):
    return hashlib.sha256(text.encode('utf-8')).digest()


def split_text(text):
    """Duplicados exactos en cualquier dominio caen en la misma partición."""
    return 'validation' if int.from_bytes(digest_text(text)[:8], 'big') % 1000 < VAL_PER_THOUSAND else 'train'


def documents(domain):
    limit = TINY_DOCS if domain == 'tiny' else FINE_DOCS
    if limit <= 0:
        return
    local_path = LOCAL_PARQUET if domain == 'tiny' else LOCAL_FINE_PARQUET
    if local_path:
        import pyarrow.parquet as pq
        batches = pq.ParquetFile(local_path).iter_batches(batch_size=128, columns=['text'])
        def local_rows():
            for batch in batches:
                yield from batch.column(0).to_pylist()
        rows = local_rows()
    else:
        from datasets import load_dataset
        if domain == 'tiny':
            ds = load_dataset('roneneldan/TinyStories', split='train', streaming=True, revision=TINY_REV)
        else:
            ds = load_dataset('HuggingFaceFW/fineweb-edu', name='sample-10BT', split='train', streaming=True, revision=FINE_REV)
        rows = (row['text'] for row in ds)
    count = 0
    for text in rows:
        if isinstance(text, str) and 0 < len(text) <= MAX_CHARS:
            yield text
            count += 1
            if count >= limit:
                break


def train_tokenizer(path):
    tok = Tokenizer(models.BPE())
    tok.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    tok.decoder = decoders.ByteLevel()
    trainer = trainers.BpeTrainer(vocab_size=VOCAB_SIZE, min_frequency=2,
        initial_alphabet=pre_tokenizers.ByteLevel.alphabet(), show_progress=False)
    def training_texts():
        seen = 0
        sources = deque(iter(text for text in documents(domain) if split_text(text) == 'train')
                        for domain in ('tiny', 'fineweb'))
        while sources and seen < TOKENIZER_DOCS:
            source = sources.popleft()
            try:
                text = next(source)
            except StopIteration:
                continue
            yield text
            seen += 1
            sources.append(source)
    tok.train_from_iterator(training_texts(), trainer=trainer)
    tok.save(str(path))
    return tok


_WORKER_TOKENIZER = None


def init_worker(tokenizer_path):
    global _WORKER_TOKENIZER
    _WORKER_TOKENIZER = Tokenizer.from_file(tokenizer_path)


def encode_block(block):
    # No hay tokens especiales registrados que puedan coincidir con texto literal.
    return [_WORKER_TOKENIZER.encode(text, add_special_tokens=False).ids for text in block]


def blocks(iterator, size=32):
    batch = []
    for text in iterator:
        batch.append(text)
        if len(batch) == size:
            yield batch
            batch = []
    if batch:
        yield batch


def ordered_encode(executor, iterator, queue_size):
    """Cola acotada, resultado en orden de origen pese al multiproceso."""
    pending = deque()
    for block in blocks(iterator):
        pending.append((block, executor.submit(encode_block, block)))
        if len(pending) >= queue_size:
            original, future = pending.popleft()
            yield original, future.result()
    while pending:
        original, future = pending.popleft()
        yield original, future.result()


class ShardWriter:
    def __init__(self, root, domain, split, dtype):
        self.root, self.domain, self.split, self.dtype = root, domain, split, np.dtype(dtype)
        self.parts, self.size, self.shards = [], 0, []
        self.docs, self.bytes = 0, 0
        self.val_file = None
        if split == 'validation':
            self.val_path = f'{domain}-validation.jsonl'
            self.val_file = (root / self.val_path).open('w', encoding='utf-8', newline='\n')

    def add(self, text, ids, eot):
        self.docs += 1
        self.bytes += len(text.encode('utf-8'))
        if self.val_file:
            self.val_file.write(json.dumps({'text': text, 'sha256': digest_text(text).hex()}, ensure_ascii=False) + '\n')
        all_ids = [*ids, eot]
        if min(all_ids) < 0 or max(all_ids) > np.iinfo(self.dtype).max:
            raise ValueError('El vocabulario excede el entero elegido')
        arr = np.asarray(all_ids, dtype=self.dtype)
        pos = 0
        while pos < len(arr):
            n = min(len(arr) - pos, SHARD_TOKENS - self.size)
            self.parts.append(arr[pos:pos+n])
            self.size += n
            pos += n
            if self.size == SHARD_TOKENS:
                self.flush()

    def flush(self):
        if self.size == 0:
            return
        name = f'{self.domain}-{self.split}-{len(self.shards):05d}.bin'
        path = self.root / name
        np.concatenate(self.parts).tofile(path)
        self.shards.append({'path': name, 'tokens': self.size, 'sha256': sha256_file(path)})
        self.parts, self.size = [], 0

    def close(self):
        self.flush()
        result = {'shards': self.shards, 'documents': self.docs, 'bytes': self.bytes}
        if self.val_file:
            self.val_file.close()
            result['validation_jsonl'] = self.val_path
            result['validation_sha256'] = sha256_file(self.root / self.val_path)
        return result


def build_pipeline():
    if not 1 <= VAL_PER_THOUSAND <= 999 or SHARD_TOKENS < 2 or WORKERS < 1:
        raise ValueError('Configuración inválida')
    if ROOT.exists() and any(ROOT.iterdir()):
        raise FileExistsError('Elige un directorio de salida vacío para no sobrescribir datos')
    ROOT.mkdir(parents=True, exist_ok=True)
    path = ROOT / 'tokenizer.json'
    tok = train_tokenizer(path)
    vocab = tok.get_vocab_size()
    eot = vocab  # ID reservado fuera del vocabulario ordinario.
    dtype = dtype_for_max_id(eot)
    print('Vocabulario ordinario:', vocab, 'EOT:', eot, 'tipo:', dtype, flush=True)
    groups = {}
    with ProcessPoolExecutor(max_workers=WORKERS, initializer=init_worker, initargs=(str(path),)) as pool:
        for domain in ('tiny', 'fineweb'):
            writers = {split: ShardWriter(ROOT, domain, split, dtype) for split in ('train', 'validation')}
            for texts, encoded in ordered_encode(pool, documents(domain), max(2, 2 * WORKERS)):
                for text, ids in zip(texts, encoded):
                    writers[split_text(text)].add(text, ids, eot)
            for split, writer in writers.items():
                groups[f'{domain}/{split}'] = writer.close()
    local_meta = {name: {'path': str(Path(path).resolve()), 'sha256': sha256_file(path)}
                  for name, path in (('tiny', LOCAL_PARQUET), ('fineweb', LOCAL_FINE_PARQUET)) if path}
    manifest = {'version': 1, 'dtype': dtype,
        'tokenizer': {'path': 'tokenizer.json', 'sha256': sha256_file(path),
                      'vocab_size': vocab, 'ordinary_vocab_size': vocab,
                      'model_vocab_size': vocab + 1, 'max_token_id': eot, 'eot_id': eot},
        'groups': groups,
        'sources': {'tiny': {'repo': 'roneneldan/TinyStories', 'revision': TINY_REV, 'limit': TINY_DOCS},
                    'fineweb': {'repo': 'HuggingFaceFW/fineweb-edu', 'revision': FINE_REV,
                                'config': 'sample-10BT', 'limit': FINE_DOCS},
                    'local_parquet': local_meta},
        'split': {'method': 'sha256 text UTF-8, first 8 bytes modulo 1000', 'validation_per_thousand': VAL_PER_THOUSAND},
        'note': 'Documentos contiguos separados por EOT; atención entre documentos no bloqueada.'}
    (ROOT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Documentos por grupo:', {k: v['documents'] for k, v in groups.items()}, flush=True)
    print('Manifiesto:', ROOT / 'manifest.json', flush=True)
    return manifest


def dtype_for_max_id(max_id):
    if not 0 <= max_id <= np.iinfo(np.uint32).max:
        raise ValueError('ID fuera de rango para uint32')
    return '<u2' if max_id <= np.iinfo(np.uint16).max else '<u4'


class WindowSampler:
    """Muestreo uniforme sobre comienzos válidos, sin cruzar shards."""
    def __init__(self, root, group, length, seed):
        self.root, self.group, self.length, self.seed = Path(root), group, int(length), int(seed)
        if self.length <= 0 or self.seed < 0:
            raise ValueError('Longitud o semilla inválida')
        self.manifest_path = self.root / 'manifest.json'
        self.manifest_hash = sha256_file(self.manifest_path)
        manifest = json.loads(self.manifest_path.read_text(encoding='utf-8'))
        self.dtype = np.dtype(manifest['dtype'])
        self.arrays, self.ends = [], []
        total = 0
        for info in manifest['groups'][group]['shards']:
            starts = info['tokens'] - self.length
            if starts <= 0:
                continue
            path = self.root / info['path']
            if path.stat().st_size != info['tokens'] * self.dtype.itemsize:
                raise ValueError('Tamaño de shard incorrecto')
            if sha256_file(path) != info['sha256']:
                raise ValueError('El contenido del shard no coincide con el manifiesto')
            self.arrays.append(np.memmap(path, mode='r', dtype=self.dtype))
            total += starts
            self.ends.append(total)
        if total <= 0:
            raise ValueError('No hay shards con ventanas completas')
        self.total = total

    def batch(self, step, micro, batch_size):
        if step < 0 or micro < 0 or batch_size <= 0:
            raise ValueError('Índices o tamaño inválidos')
        key = f'{self.seed}:{step}:{micro}'.encode('ascii')
        entropy = int.from_bytes(hashlib.sha256(key).digest()[:16], 'little')
        rng = np.random.default_rng(entropy)
        positions = rng.integers(0, self.total, size=batch_size)
        xs, ys = [], []
        for pos in positions:
            shard = int(np.searchsorted(self.ends, pos, side='right'))
            start = int(pos) - (self.ends[shard-1] if shard else 0)
            window = np.array(self.arrays[shard][start:start+self.length+1], dtype=np.int64)
            xs.append(window[:-1])
            ys.append(window[1:])
        return np.stack(xs), np.stack(ys)

    def checkpoint(self, next_step, next_micro=0):
        return {'manifest_sha256': self.manifest_hash, 'group': self.group,
                'length': self.length, 'seed': self.seed,
                'next_step': int(next_step), 'next_micro': int(next_micro)}

    def validate_checkpoint(self, state):
        expected = self.checkpoint(state['next_step'], state['next_micro'])
        if state != expected:
            raise ValueError('El checkpoint no corresponde a este sampler o manifiesto')


if __name__ == '__main__':
    build_pipeline()
    sampler = WindowSampler(ROOT, 'tiny/train', length=32 if QUICK else 256, seed=2007)
    start = time.perf_counter()
    for step in range(10):
        x, y = sampler.batch(step, 0, 8)
        assert np.array_equal(x[:, 1:], y[:, :-1])
    elapsed = time.perf_counter() - start
    print('Lector: tokens/s de CPU observados:', round(10 * x.size / elapsed), flush=True)
    print('La comparación con la GPU requiere medir su rendimiento en el mismo equipo.', flush=True)
