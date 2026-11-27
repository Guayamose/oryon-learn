"""Audita y resume las evaluaciones completas compartidas por m23-l11.

Prepara archivos locales para summarize_grpo.py sin modificar la campaña
original. El contraste es por problema y se calcula con n=256, no con 16
muestras escogidas a posteriori. No carga ningún modelo.
"""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path

import countdown

ROOT = Path(__file__).resolve().parent
COMPARE = ROOT.parent / 'l11' / 'compare_passk.py'
REV = '7ae557604adf67be50417f59c2c2f167def9a775'
MODEL_SHA = 'fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'
ADAPTER_SHA = 'e6042a5789a237b0d48ab7db53f5746cf21faa43f53c6068851b39c105b5f777'


def digest(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda: f.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def load_compare():
    spec = importlib.util.spec_from_file_location('shared_passk', COMPARE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--base', required=True)
    ap.add_argument('--trained', required=True)
    ap.add_argument('--output', required=True)
    args = ap.parse_args()
    folders = [Path(args.base), Path(args.trained)]
    protocols = [json.loads((p / 'protocol.json').read_text(encoding='utf8')) for p in folders]
    fixed = {'backend': 'vllm', 'revision': REV, 'model_sha256': MODEL_SHA,
             'count': 200, 'samples': 256, 'temperature': .8, 'top_p': .9,
             'top_k': -1, 'repetition_penalty': 1.1, 'max_tokens': 256,
             'seed_rule': '4100000 + problem*1000 + group*8 + child_index (0..7)',
             'countdown_sha256': digest(countdown.__file__)}
    for p in protocols:
        if any(p.get(key) != value for key, value in fixed.items()):
            raise ValueError('El protocolo no corresponde al contrato reservado')
    if protocols[0].get('adapter_sha256') is not None or protocols[1].get('adapter_sha256') != ADAPTER_SHA:
        raise ValueError('Se requieren la base y el adaptador final de 900 pasos')
    if {k: v for k, v in protocols[0].items() if k != 'adapter_sha256'} != {
            k: v for k, v in protocols[1].items() if k != 'adapter_sha256'}:
        raise ValueError('Los protocolos base y entrenado son distintos')

    comparator = load_compare()
    datasets = [comparator.read_run(p)[1] for p in folders]
    _, tasks = countdown.make_tasks(300, 200)
    file_hashes = []
    for folder, rows in zip(folders, datasets):
        hashes = []
        for index, (row, task) in enumerate(zip(rows, tasks)):
            if row['task'] != task:
                raise ValueError(f'Problema reservado {index} incompatible')
            for sample in row['samples']:
                checked = countdown.rewards(sample['text'], task['numbers'], task['target'])
                if any(sample.get(k) != checked[k] for k in ('correct', 'format', 'value')):
                    raise ValueError(f'Verificación incompatible en problema {index}')
            hashes.append(digest(folder / f'test-{index:04d}.json'))
        file_hashes.append(hashes)

    result = comparator.curve(*datasets, list(range(200)), 0, [1, 8, 16])
    result.update({'backend': 'vllm', 'estimator': '1 - C(n-c,k)/C(n,k), n=256',
                   'bootstrap': '2000 remuestras emparejadas por problema; semilla 73',
                   'protocol_sha256': [digest(p / 'protocol.json') for p in folders],
                   'source_test_sha256': file_hashes,
                   'verifier_sha256': digest(countdown.__file__),
                   'comparison_sha256': digest(COMPARE), 'code_sha256': digest(__file__)})
    out = Path(args.output)
    out.mkdir(parents=True, exist_ok=True)
    (out / 'comparison.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf8')
    for index, name in enumerate(('base', 'trained')):
        target = out / name
        target.mkdir(exist_ok=True)
        (target / 'protocol.json').write_text(json.dumps(protocols[index], ensure_ascii=False, indent=2), encoding='utf8')
        # summarize_grpo.py usa únicamente las medias; se conservan también
        # los intervalos de la comparación en comparison.json.
        summary = {str(row['k']): {'mean': row[name]} for row in result['curve']}
        (target / 'summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf8')
    print('200 problemas × 256 muestras por política auditados; comparación reservada guardada')


if __name__ == '__main__':
    main()
