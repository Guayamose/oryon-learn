"""Resume evaluaciones reales de p08-l08; no crea ni rellena métricas ausentes."""
import json
import os
import hashlib
from itertools import combinations
from pathlib import Path
import numpy as np

ROOT = Path(os.environ.get('P08_FINAL_DIR', 'p08-final'))
NAMES = ('base', 'sft', 'dpo', 'grpo')
data = {name: json.loads((ROOT / f'{name}.json').read_text(encoding='utf-8')) for name in NAMES}
judge = json.loads((ROOT / 'judge-final.json').read_text(encoding='utf-8'))
test_path = Path(os.environ['P08_L04_DIR']) / 'test.json'
if judge['manifest']['questions_sha256'] != hashlib.sha256(test_path.read_bytes()).hexdigest():
    raise ValueError('El examen del juez ha cambiado')
for name in NAMES:
    if judge['manifest']['inputs_sha256'][name] != hashlib.sha256((ROOT / f'{name}.json').read_bytes()).hexdigest():
        raise ValueError('El juez no corresponde a las mismas salidas evaluadas')
identities = [data[name]['metadata']['identidades'] for name in NAMES]
if any(item != identities[0] for item in identities[1:]):
    raise ValueError('Los conjuntos o la plantilla difieren entre variantes')
common_keys = ('script_sha256', 'verifier_sha256', 'model', 'revision', 'base_weights_sha256',
               'identidades', 'torch', 'gpu', 'packages', 'gsm_max_tokens', 'ifeval_max_tokens', 'decoding')
manifests = [data[name]['metadata']['evaluation_manifest'] for name in NAMES]
common = {key: manifests[0][key] for key in common_keys}
if any({key: manifest[key] for key in common_keys} != common for manifest in manifests[1:]):
    raise ValueError('El código, los pesos base o el protocolo difieren entre variantes')

def task(record, name):
    result = record['results']
    if name == 'cwe':
        rows = result['cwe']; return [r['id'] for r in rows], np.array([r['correcto'] for r in rows], float)
    if name in ('memory', 'gsm8k'):
        rows = result[name]; return [r['id'] for r in rows], np.array([r['correct'] for r in rows], float)
    if name in ('ifeval_strict', 'ifeval_loose'):
        rows = result['ifeval']; key = 'prompt_level_strict_acc' if name.endswith('strict') else 'prompt_level_loose_acc'
        return [r['id'] for r in rows], np.array([r['metrics'][key] for r in rows], float)
    domain, metric = name.split(':')
    values = result[domain][metric]
    return list(range(len(values))), np.array(values, float)

TASKS = ('cwe', 'memory', 'gsm8k', 'ifeval_strict', 'ifeval_loose',
         'arc_easy:acc', 'arc_easy:acc_norm', 'hellaswag:acc', 'hellaswag:acc_norm')
report = {'protocolo': identities[0], 'repeticiones_bootstrap': 10000, 'semilla': 0,
          'nota': 'Intervalos percentiles emparejados por pregunta; comparaciones múltiples exploratorias, no ajustadas.',
          'juez': {'model': judge['manifest']['model'], 'revision': judge['manifest']['revision'],
                   'resultados': {key: {k: v for k, v in value.items() if k != 'rows'}
                                  for key, value in judge['results'].items()}},
          'tareas': {}}
for name in TASKS:
    values = {variant: task(data[variant], name) for variant in NAMES}
    ids = values['base'][0]
    if not ids or any(values[variant][0] != ids for variant in NAMES):
        raise ValueError(f'Identificadores desalineados en {name}')
    n = len(ids)
    index = np.random.default_rng(0).integers(0, n, (10000, n))
    row = {'n': n, 'variantes': {}, 'diferencias': {}}
    for variant in NAMES:
        v = values[variant][1]
        ci = np.percentile(v[index].mean(axis=1), [2.5, 97.5]).tolist()
        row['variantes'][variant] = {'media': float(v.mean()), 'ic95': ci}
    for a, b in combinations(NAMES, 2):
        diff = values[b][1] - values[a][1]
        ci = np.percentile(diff[index].mean(axis=1), [2.5, 97.5]).tolist()
        row['diferencias'][f'{b}-{a}'] = {'media': float(diff.mean()), 'ic95': ci,
            'excluye_cero': bool(ci[0] > 0 or ci[1] < 0),
            'a_falla_b_acierta': int(np.count_nonzero(diff == 1)),
            'a_acierta_b_falla': int(np.count_nonzero(diff == -1))}
    report['tareas'][name] = row

report['impuesto_medio_dos_tareas'] = {}
for variant in ('sft', 'dpo', 'grpo'):
    drops = [report['tareas'][task]['variantes']['base']['media'] -
             report['tareas'][task]['variantes'][variant]['media'] for task in ('arc_easy:acc', 'hellaswag:acc')]
    report['impuesto_medio_dos_tareas'][variant] = float(np.mean(drops))

path = ROOT / 'report.json'
if path.exists(): raise FileExistsError('Ya existe un informe; conserva la ejecución anterior')
temporary = path.with_suffix('.json.tmp')
with temporary.open('w', encoding='utf-8') as file:
    json.dump(report, file, ensure_ascii=False, indent=2)
    file.flush(); os.fsync(file.fileno())
os.replace(temporary, path)
print('Informe guardado:', path)
