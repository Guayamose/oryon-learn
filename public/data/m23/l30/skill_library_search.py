"""Adquiere planes del DSL por búsqueda y feedback; usa solo desarrollo."""
import argparse
import hashlib
import itertools
import json
from pathlib import Path

from skill_library_env import SKILLS, execute


def digest(data):
    return hashlib.sha256(data).hexdigest()


def candidates():
    # Orden fijo, independiente de familia, tarea y respuesta. Solo operandos
    # observables del problema y referencias del DSL; no enumera enteros libres.
    ops = ('add', 'sub', 'mul')
    source = ('a', 'b', 'c')
    following = ('a', 'b', 'c', '$0', '$1')
    for op1, a1, b1, op2, a2, b2, result in itertools.product(
        ops, source, source, ops, following, following, ('$0', '$1')
    ):
        yield {'steps': [{'op': op1, 'a': a1, 'b': b1},
                         {'op': op2, 'a': a2, 'b': b2}], 'result': result}


def instantiate(template, task):
    def value(x):
        return task[x] if x in ('a', 'b', 'c') else x
    return {'steps': [{'op': s['op'], 'a': value(s['a']), 'b': value(s['b'])}
                      for s in template['steps']], 'result': template['result']}


def acquire(tasks):
    records, skills, missing = [], [], []
    for family in SKILLS:
        examples = [t for t in tasks if t['skill'] == family['id']]
        if len(examples) != 4:
            raise ValueError('se requieren cuatro tareas de desarrollo por familia')
        first, *held_development = examples
        checks = 0
        chosen = None
        for candidate in candidates():
            checks += 1
            if execute(instantiate(candidate, first), first)['success']:
                chosen = candidate
                break
        validation = []
        if chosen is not None:
            for task in held_development:
                verdict = execute(instantiate(chosen, task), task)
                validation.append({'task_id': task['id'], 'verdict': verdict})
        passes = len(validation) == 3 and all(v['verdict']['success'] for v in validation)
        if passes:
            skills.append({'id': family['id'], 'description': family['description'],
                           'template': chosen, 'source_task_id': first['id'],
                           'validation_task_ids': [t['id'] for t in held_development]})
        else:
            missing.append(family['id'])
        records.append({'family': family['id'], 'source_task_id': first['id'],
                        'candidate_verifier_calls': checks, 'chosen': chosen,
                        'validation': validation, 'accepted': passes})
    return {'skills': skills, 'missing_families': missing, 'families': records,
            'candidate_verifier_calls': sum(x['candidate_verifier_calls'] for x in records),
            'validation_verifier_calls': sum(len(x['validation']) for x in records)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--tasks', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    source = Path(args.tasks)
    data = json.loads(source.read_text(encoding='utf8'))
    tasks = data['development']  # No se inspecciona la partición test.
    output = Path(args.output)
    if output.exists():
        raise ValueError('refusing to overwrite frozen acquisition')
    result = acquire(tasks)
    result.update({'protocol': 'development-dsl-search-v1',
                   'dataset_sha256': digest(source.read_bytes()),
                   'development_sha256': digest(json.dumps(tasks, sort_keys=True, ensure_ascii=False).encode()),
                   'script_sha256': digest(Path(__file__).read_bytes()),
                   'environment_sha256': digest(Path(__file__).with_name('skill_library_env.py').read_bytes()),
                   'construction': 'enumeración determinista de 4050 planes simbólicos posibles por caso; '
                                   'primer éxito del verificador exacto; no se reintenta tras fallar validación',
                   'cost': 'llamadas al verificador; cero llamadas al modelo y cero tokens de modelo',
                   'limitation': 'feedback exacto sobre flujo, catálogo acotado y tareas sintéticas; '
                                 'la validación restante es desarrollo, no test reservado'})
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(json.dumps({'accepted': len(result['skills']), 'missing': result['missing_families'],
                      'candidate_calls': result['candidate_verifier_calls'],
                      'validation_calls': result['validation_verifier_calls'],
                      'sha256': digest(output.read_bytes())}, ensure_ascii=False))


if __name__ == '__main__':
    main()
