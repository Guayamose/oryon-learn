"""Registra los índices exactos de los subconjuntos anidados de entrenamiento."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def train_records(root, label):
    info_path = root / 'meta/info.json'
    provenance_path = root / 'meta/atlas_procedencia.jsonl'
    info = json.loads(info_path.read_text(encoding='utf-8'))
    records = [json.loads(line) for line in provenance_path.read_text(encoding='utf-8').splitlines()]
    start, end = map(int, info['splits']['train'].split(':'))
    if len(records) != info['total_episodes'] or [r['episode_index'] for r in records] != list(range(len(records))):
        raise ValueError(f'Proveniencia desordenada o incompleta: {label}')
    selected = [{'origen': label, 'episode_index': record['episode_index'], 'semilla': record['semilla']}
                for record in records[start:end]]
    return selected, {'info_sha256': digest(info_path), 'procedencia_sha256': digest(provenance_path),
                      'datos_sha256': digest(root / 'data/chunk-000/file-000.parquet'),
                      'particion_train': [start, end]}


parser = argparse.ArgumentParser()
parser.add_argument('--original', type=Path, required=True)
parser.add_argument('--extra', type=Path, required=True)
parser.add_argument('--out', type=Path, required=True)
args = parser.parse_args()
original, original_hashes = train_records(args.original, 'original')
extra, extra_hashes = train_records(args.extra, 'extra')
if len(original) != 80 or len(extra) != 120:
    raise ValueError('Se esperaba una reserva de 80 + 120 episodios')
pool = original + extra
if len({record['semilla'] for record in pool}) != 200:
    raise ValueError('Las semillas de la reserva deben ser distintas')
permutation = np.random.default_rng(2026).permutation(len(pool)).tolist()
ordered = [pool[index] for index in permutation]
out = {'subset_seed': 2026, 'numpy': np.__version__, 'pool_size': len(pool),
       'source_hashes': {'original': original_hashes, 'extra': extra_hashes},
       'pool_order': pool, 'permutation_indices': permutation,
       'subsets': {str(n): ordered[:n] for n in (10, 25, 50, 100, 200)}}
args.out.write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('Subconjuntos anidados registrados:', ', '.join(out['subsets']))
