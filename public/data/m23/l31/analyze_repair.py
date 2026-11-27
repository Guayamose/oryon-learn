"""Analiza diez reparaciones pareadas: techo común no equivale a gasto idéntico."""
import json
import math
from random import Random
from statistics import mean
import sys


def analyze(rows, expected=10, draws=2000, seed=31, budget=None):
    if expected < 2 or draws < 100:
        raise ValueError('invalid sample or bootstrap count')
    groups = {'stage': {}, 'codeact': {}}
    for row in rows:
        variant = row.get('variant')
        if variant not in groups or not isinstance(row.get('task'),str) or not row['task'] or row['task'] in groups[variant]:
            raise ValueError('unknown variant or duplicated task')
        if type(row.get('success')) is not bool:
            raise ValueError('success must be boolean')
        if any(type(row.get(k)) is not int or row[k] < 0 for k in ('tokens', 'model_calls')):
            raise ValueError('invalid recorded cost')
        if budget is not None and row['tokens'] > budget:
            raise ValueError('recorded cost exceeds token ceiling')
        groups[variant][row['task']] = row
    ids = set(groups['stage'])
    if len(ids) != expected or set(groups['codeact']) != ids:
        raise ValueError('incomplete pairs')
    ids = sorted(ids)
    diff = [int(groups['stage'][i]['success'])-int(groups['codeact'][i]['success']) for i in ids]
    rng = Random(seed)
    bootstrap = sorted(mean(rng.choice(diff) for _ in diff) for _ in range(draws))
    summary = {}
    for variant, group in groups.items():
        summary[variant] = {'success':mean(int(group[i]['success']) for i in ids),
                            'mean_tokens':mean(group[i]['tokens'] for i in ids),
                            'mean_model_calls':mean(group[i]['model_calls'] for i in ids)}
        if all('seconds' in group[i] for i in ids):
            times=[group[i]['seconds'] for i in ids]
            if any(not isinstance(t,(int,float)) or not math.isfinite(t) or t<0 for t in times):
                raise ValueError('invalid recorded duration')
            summary[variant]['mean_seconds']=mean(times)
    return {'n_tasks':len(ids), 'conditions':summary,
            'paired_difference_stage_minus_codeact':mean(diff),
            'paired_bootstrap_95':[bootstrap[int(.025*draws)],bootstrap[min(draws-1,int(.975*draws))]],
            'transitions':{'both_success':sum(groups['stage'][i]['success'] and groups['codeact'][i]['success'] for i in ids),
                           'stage_only':diff.count(1),'codeact_only':diff.count(-1),'both_fail':sum(not groups['stage'][i]['success'] and not groups['codeact'][i]['success'] for i in ids)},
            'limitation':'common token ceiling, not identical observed spending; '
                         'ten tasks share one synthetic family; interval is conditional on these tasks'}


if __name__ == '__main__':
    with open(sys.argv[1],encoding='utf8') as source:
        lines=[json.loads(line) for line in source]
    metadata=lines[0]['metadata']
    print(json.dumps(analyze(lines[1:],expected=metadata['tasks'],budget=metadata['budget_total_tokens']),ensure_ascii=False,indent=2))
