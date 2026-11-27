"""Contrastes pareados por tarea, remuestreando familias y tareas."""
from collections import defaultdict
import json
from random import Random
from statistics import mean
import sys
from sensitivity import CONDITIONS

def analyze(rows,draws=2000,seed=28):
    pairs={}
    for row in rows:
        key=(row['task'],row['condition'])
        if key in pairs:raise ValueError('duplicate')
        pairs[key]=row
    tasks=sorted({r['task'] for r in rows})
    if len(tasks)!=40 or len(rows)!=160:raise ValueError('40 tareas y cuatro condiciones requeridas')
    if len({(r['model'],r['revision']) for r in rows})!=1:raise ValueError('models mixed')
    out={}; rng=Random(seed)
    for condition in CONDITIONS:
        rows_by_family=defaultdict(list)
        for task in tasks:
            a=pairs[(task,'baseline')]; b=pairs[(task,condition)]
            if a['family']!=b['family']:raise ValueError('family mismatch')
            rows_by_family[a['family']].append(int(b['success'])-int(a['success']))
        groups=sorted(rows_by_family); bootstrap=[]
        for _ in range(draws):
            sample=[]
            for _ in groups:
                values=rows_by_family[rng.choice(groups)]
                sample.extend(rng.choice(values) for _ in values)
            bootstrap.append(mean(sample))
        bootstrap.sort()
        condition_rows=[pairs[(task,condition)] for task in tasks]
        baseline_rows=[pairs[(task,'baseline')] for task in tasks]
        out[condition]={'success_count':sum(int(r['success']) for r in condition_rows),
            'success':mean(int(r['success']) for r in condition_rows),
            'gained_vs_baseline':sum(not a['success'] and b['success'] for a,b in zip(baseline_rows,condition_rows)),
            'lost_vs_baseline':sum(a['success'] and not b['success'] for a,b in zip(baseline_rows,condition_rows)),
            'difference_from_baseline':mean(v for group in rows_by_family.values() for v in group),
            'interval_95':[bootstrap[int(.025*draws)],bootstrap[min(draws-1,int(.975*draws))]],
            'mean_tokens':mean(r['tokens'] for r in condition_rows),
            'mean_seconds':mean(r['seconds'] for r in condition_rows),
            'mean_errors':mean(r['tool_or_format_errors'] for r in condition_rows),
            'successful_tool_after_error':sum(r['successful_tool_after_error'] for r in condition_rows)}
    return {'n':40,'conditions':out,'bootstrap':'familias y tareas; solo tres familias sintéticas',
            'caveat':'una trayectoria por condición; no mide varianza de semillas ni garantiza validez externa'}

if __name__=='__main__':
    with open(sys.argv[1],encoding='utf8') as f: data=[json.loads(x) for x in f]
    print(json.dumps(analyze(data),ensure_ascii=False,indent=2))
