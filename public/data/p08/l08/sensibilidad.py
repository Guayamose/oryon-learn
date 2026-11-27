"""Análisis de sensibilidad tras exposición accidental de algunos ítems del examen."""
import json
import os
from itertools import combinations
from pathlib import Path
import numpy as np

ROOT = Path(os.environ.get('P08_FINAL_DIR', 'p08-final'))
NAMES = ('base', 'sft', 'dpo', 'grpo')
IFEVAL_EXPOSED = (1000, 1001, 1005, 1012, 1019, 102, 1021, 1040)
EXPOSED = {'arc_easy': (0, 1, 2), 'hellaswag': (0, 1, 2), 'ifeval': IFEVAL_EXPOSED}
IDENTITIES = {'arc_sha256': 'a09864ff9c498f8852c5d3707450bae06d3b2ca9a35de8b45e2838b025ead9b4',
              'hellaswag_sha256': 'f38f85fad4836725a33d15a3389ed960e75aaabad28c8afc3b1a6d3f88d84fd2',
              'ifeval_sha256': 'db3afa8668a594a24d12f5c2c17ef5743b8e5e3bd0ab8790507c47774989cfe9'}


def summarize(ids, values, excluded, reps=10000):
    if len(set(ids)) != len(ids) or set(excluded) - set(ids):
        raise ValueError('Los identificadores expuestos no coinciden con la evaluación')
    if any(len(values[name]) != len(ids) for name in NAMES): raise ValueError('Longitudes desalineadas')
    output = {}
    for label, selected in [('completo', np.ones(len(ids), dtype=bool)),
                            ('sin_expuestos', np.array([item not in excluded for item in ids]))]:
        n = int(selected.sum())
        if not n: raise ValueError('Sin preguntas para el análisis')
        vectors = {name: np.asarray(values[name], dtype=float)[selected] for name in NAMES}
        if any(not np.isfinite(v).all() or not np.isin(v, [0, 1]).all() for v in vectors.values()):
            raise ValueError('Las respuestas deben ser indicadores binarios finitos')
        draws = np.random.default_rng(0).integers(0, n, (reps, n))
        result = {'n': n, 'variants': {}, 'paired_differences': {}}
        for name, vector in vectors.items():
            result['variants'][name] = {'mean': float(vector.mean()),
                'ci95': np.percentile(vector[draws].mean(1), [2.5, 97.5]).tolist()}
        for a, b in combinations(NAMES, 2):
            delta = vectors[b] - vectors[a]
            result['paired_differences'][f'{b}-{a}'] = {'mean': float(delta.mean()),
                'ci95': np.percentile(delta[draws].mean(1), [2.5, 97.5]).tolist(),
                'improved': int((delta > 0).sum()), 'worsened': int((delta < 0).sum())}
        output[label] = result
    return output


def main():
    data = {name: json.loads((ROOT / f'{name}.json').read_text(encoding='utf-8')) for name in NAMES}
    identities = [data[name]['metadata']['identidades'] for name in NAMES]
    if any(item != identities[0] for item in identities[1:]) or any(identities[0][k] != v for k, v in IDENTITIES.items()):
        raise ValueError('Las evaluaciones no corresponden a las reservas documentadas')
    common_keys = ('script_sha256', 'verifier_sha256', 'model', 'revision', 'base_weights_sha256',
                   'identidades', 'torch', 'gpu', 'packages', 'gsm_max_tokens', 'ifeval_max_tokens', 'decoding')
    manifests = [data[name]['metadata']['evaluation_manifest'] for name in NAMES]
    if any(any(manifest[key] != manifests[0][key] for key in common_keys) for manifest in manifests[1:]):
        raise ValueError('Los protocolos de evaluación difieren entre variantes')
    output = {'note': 'Análisis descriptivo del efecto de excluir ítems expuestos por el perfil interrumpido; '
                      'no demuestra ausencia de sesgo ni reemplaza la tabla completa.',
              'reps': 10000, 'seed': 0, 'exposed_ids': {k: list(v) for k, v in EXPOSED.items()}, 'tasks': {}}
    for task, metrics in [('arc_easy', ('acc', 'acc_norm')), ('hellaswag', ('acc', 'acc_norm')),
                          ('ifeval', ('strict', 'loose'))]:
        for metric in metrics:
            if task == 'ifeval':
                rows = {name: data[name]['results'][task] for name in NAMES}
                ids = [row['id'] for row in rows['base']]
                if any([row['id'] for row in rows[name]] != ids for name in NAMES): raise ValueError('IFEval desalineado')
                key = 'prompt_level_strict_acc' if metric == 'strict' else 'prompt_level_loose_acc'
                values = {name: [row['metrics'][key] for row in rows[name]] for name in NAMES}
            else:
                values = {name: data[name]['results'][task][metric] for name in NAMES}
                ids = list(range(len(values['base'])))
            expected_n = {'arc_easy': 2376, 'hellaswag': 2000, 'ifeval': 541}[task]
            if len(ids) != expected_n: raise ValueError('Tamaño de examen inesperado')
            output['tasks'][f'{task}:{metric}'] = summarize(ids, values, set(EXPOSED[task]))
    path = ROOT / 'sensitivity-exposure.json'
    if path.exists(): raise FileExistsError(path)
    temporary = path.with_suffix('.json.tmp')
    with temporary.open('w', encoding='utf-8') as file:
        json.dump(output, file, ensure_ascii=False, indent=2); file.flush(); os.fsync(file.fileno())
    os.replace(temporary, path)
    print('Análisis de sensibilidad guardado:', path)


if __name__ == '__main__': main()
