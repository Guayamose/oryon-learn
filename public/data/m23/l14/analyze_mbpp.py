"""Curvas de éxito por llamadas y por límite común de tokens totales."""
import json
import importlib.util
from pathlib import Path
from statistics import mean
import sys

METHODS=('resample','binary','repair','reflexion')

def evaluation_library():
    here=Path(__file__).resolve()
    candidates=[here.with_name('evaluation.py'),here.parent.parent/'l04'/'evaluation.py']
    if len(here.parents)>4:candidates.append(here.parents[4]/'public/data/m23/l04/evaluation.py')
    path=next((p for p in candidates if p.is_file()),None)
    if path is None:raise FileNotFoundError('Descarga evaluation.py de la lección 4 junto a este analizador')
    spec=importlib.util.spec_from_file_location('m23_l04_evaluation',path)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module

def analyze(rows,draws=2000,seed=14,expected=50):
    by_method={method:{} for method in METHODS}
    for row in rows:
        group=by_method[row['method']]
        if row['task_id'] in group:raise ValueError('duplicate task')
        group[row['task_id']]=row
    task_ids=set(by_method['resample'])
    if len(task_ids)!=expected or expected<2 or any(set(group)!=task_ids for group in by_method.values()):raise ValueError('incomplete pairs')
    ids=sorted(task_ids);out={};evaluation=evaluation_library()
    def at_calls(row,cap):
        allowed=[j for j,c in enumerate(row['prefix_model_calls']) if c<=cap]
        return int(row['prefix_success'][allowed[-1]]) if allowed else 0
    for method_index,(method,group) in enumerate(by_method.items()):
        curves=[]
        for call_index,calls in enumerate((1,2,3,4,5)):
            values=[at_calls(group[i],calls) for i in ids]
            baseline=[at_calls(by_method['resample'][i],calls) for i in ids]
            diffs=[v-b for v,b in zip(values,baseline)]
            interval=evaluation.paired_bootstrap([[x] for x in baseline],[[x] for x in values],n_boot=draws,seed=seed+100*method_index+call_index)
            used=[]
            for i in ids:
                row=group[i];possible=[j for j,c in enumerate(row['prefix_model_calls']) if c<=calls]
                used.append(row['prefix_tokens'][possible[-1]] if possible else 0)
            curves.append({'calls':calls,'success':mean(values),'difference_from_resample':mean(diffs),
                           'paired_95':list(interval),'mean_prefix_tokens':mean(used)})
        budgets=[]
        for cap_index,cap in enumerate((512,1024,2048,4096)):
            def at_tokens(row):
                possible=[j for j,cost in enumerate(row['prefix_tokens']) if cost<=cap]
                return int(row['prefix_success'][possible[-1]]) if possible else 0
            success=[at_tokens(group[i]) for i in ids]
            baseline=[at_tokens(by_method['resample'][i]) for i in ids]
            diffs=[value-b for value,b in zip(success,baseline)]
            interval=evaluation.paired_bootstrap([[x] for x in baseline],[[x] for x in success],n_boot=draws,seed=seed+100*method_index+20+cap_index)
            used=[]
            for i in ids:
                row=group[i];possible=[cost for cost in row['prefix_tokens'] if cost<=cap]
                used.append(possible[-1] if possible else 0)
            budgets.append({'max_total_tokens':cap,'success':mean(success),
                            'difference_from_resample':mean(diffs),
                            'paired_95':list(interval),'mean_prefix_tokens':mean(used)})
        durations=[[entry.get('usage',{}).get('wall_seconds') for entry in group[i].get('candidates',[])+group[i].get('reflections',[])] for i in ids]
        complete_durations=all(row and all(type(x) in (int,float) and x>=0 for x in row) for row in durations)
        out[method]={'calls':curves,'budget_caps':budgets,
                     'mean_input_tokens':mean(group[i]['prompt_tokens'] for i in ids),
                     'mean_output_tokens':mean(group[i]['completion_tokens'] for i in ids),
                     'mean_generation_seconds':mean(sum(row) for row in durations) if complete_durations else None,
                     'filter_rejected_candidates':sum(c.get('feedback',{}).get('status')=='rejected'
                                                       for i in ids for c in group[i].get('candidates',[])),
                     'tasks_with_filter_rejection':sum(any(c.get('feedback',{}).get('status')=='rejected'
                                                            for c in group[i].get('candidates',[])) for i in ids)}
    return {'n_tasks':len(ids),'conditions':out,
            'limitation':'matched token/call ceilings, not identical observed costs; reflection uses extra calls; '
                         'three candidate proposals maximum, so some methods exhaust before larger call ceilings; '
                         'token curves retrospectively retain completed prefixes and do not enact a strict online budget; '
                         'visible/hidden MBPP tests are public'}

if __name__=='__main__':
    with open(sys.argv[1],encoding='utf8') as f:lines=[json.loads(x) for x in f]
    metadata=lines[0]['metadata']
    result=analyze(lines[1:],expected=len(metadata['indices']))
    result['metadata']=metadata
    print(json.dumps(result,ensure_ascii=False,indent=2))
