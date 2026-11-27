"""Audita y resume el contraste pareado; no consulta el modelo."""
import argparse
import hashlib
import json
import random
import statistics
from collections import Counter
from pathlib import Path

from transformers import AutoTokenizer
from skill_library_constraints import SyntaxConstraint
from skill_library_eval import MODEL, REV
from skill_library_search_eval import configuration, check_history


def analyze(path, tasks_path, library_path):
    path = Path(path); raw = path.read_bytes(); lines = raw.decode('utf8').splitlines()
    observed = json.loads(lines[0])['metadata']
    split = observed['split']
    if split not in ('development', 'test'): raise ValueError('split desconocido')
    tasks, skills, expected = configuration(tasks_path, library_path, split)
    if observed != expected: raise ValueError('configuración distinta')
    journal = Path(str(path) + '.calls.jsonl'); jraw = journal.read_bytes()
    calls_lines = jraw.decode('utf8').splitlines()
    if json.loads(calls_lines[0]) != {'metadata': expected}: raise ValueError('diario distinto')
    rows, calls = {}, {}
    for line in lines[1:]:
        item = json.loads(line); key = (item['task_id'], item['condition'])
        if key in rows: raise ValueError('fila duplicada')
        rows[key] = item
    for line in calls_lines[1:]:
        item = json.loads(line); key = (item['task_id'], item['condition'], item['attempt'])
        if key in calls: raise ValueError('llamada duplicada')
        calls[key] = item
    tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REV, local_files_only=True)
    check_history(tasks, skills, rows, calls, tokenizer, SyntaxConstraint(tokenizer, 0), split)
    if len(rows) != len(tasks) * 2 or len(calls) != len(tasks) * 6:
        raise ValueError('comparación incompleta')
    groups = {c: [rows[(t['id'], c)] for t in tasks] for c in ('retry', 'library')}
    diffs = [int(b['success_at_3']) - int(a['success_at_3'])
             for a, b in zip(groups['retry'], groups['library'])]
    rng = random.Random(30340)
    boot = sorted(sum(rng.choice(diffs) for _ in diffs) / len(diffs) for _ in range(10000))
    conditions = {}
    for condition, group in groups.items():
        conditions[condition] = {
            'success_at_3': sum(x['success_at_3'] for x in group),
            'mean_input_tokens': statistics.mean(x['input_tokens'] for x in group),
            'mean_output_tokens': statistics.mean(x['output_tokens'] for x in group),
            'mean_total_tokens': statistics.mean(x['total_tokens'] for x in group),
            'max_total_tokens': max(x['total_tokens'] for x in group),
            'truncated_attempts': sum(a['event']['end_reason'] == 'length' for x in group for a in x['attempts'])}
    paired = Counter(('both' if a['success_at_3'] and b['success_at_3'] else
                      'retry_only' if a['success_at_3'] else
                      'library_only' if b['success_at_3'] else 'neither')
                     for a, b in zip(groups['retry'], groups['library']))
    families = {}
    for family in dict.fromkeys(t['skill'] for t in tasks):
        indices = [i for i, t in enumerate(tasks) if t['skill'] == family]
        families[family] = {'tasks': len(indices), **{c: sum(groups[c][i]['success_at_3'] for i in indices)
                                                      for c in groups}}
    retrieved = []
    for task in tasks:
        event = calls[(task['id'], 'library', 0)]
        selected = event['retrieval']
        match = next((s for s in skills if s['id'] == selected['id']), None)
        template = None if match is None else {
            'steps': [{'op': match['ops'][0], 'a': 'a', 'b': 'b'},
                      {'op': match['ops'][1], 'a': '$0', 'b': 'c'}], 'result': '$1'}
        retrieved.append({'task_id': task['id'], 'family': task['skill'],
                          **selected, 'template': template})
    return {'metadata': expected, 'tasks': len(tasks), 'calls': len(calls),
            'source_sha256': hashlib.sha256(raw).hexdigest(),
            'journal_sha256': hashlib.sha256(jraw).hexdigest(),
            'conditions': conditions, 'paired': dict(paired), 'families': families,
            'difference_library_minus_retry': statistics.mean(diffs),
            'paired_bootstrap_95': [boot[250], boot[9750]], 'retrievals': retrieved,
            'construction': {'candidate_verifier_calls': 4942, 'validation_verifier_calls': 12,
                             'model_calls': 0, 'model_tokens': 0,
                             'verifier_calls_per_evaluation_task': 4954 / len(tasks)},
            'limitation': 'asignación común, consumo desigual; búsqueda con verificador exacto '
                          'y tareas sintéticas; semilla común no iguala muestras'}


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('--input', required=True); p.add_argument('--tasks', required=True)
    p.add_argument('--library', required=True); p.add_argument('--output', required=True)
    args = p.parse_args()
    result = analyze(args.input, args.tasks, args.library)
    output = Path(args.output)
    if output.exists(): raise ValueError('refusing to overwrite')
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(json.dumps({'tasks': result['tasks'], 'difference': result['difference_library_minus_retry']}))
