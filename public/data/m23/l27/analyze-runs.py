"""Intervalos agrupados por tarea, cinco intentos de cada adaptador."""
import json,random,statistics,sys
from collections import defaultdict
from pathlib import Path
root=Path('agent-bench')
kind=sys.argv[1] if len(sys.argv)>1 else 'cpu'
filename={'cpu':'agent_runs.json','fp16cuda':'agent_runs_fp16cuda.json'}[kind]
rows=json.loads((root/filename).read_text(encoding='utf8'))
assert len(rows)==400 and all(r['success'] is not None for r in rows), 'Hay intentos ausentes o errores de infraestructura/adaptador.'
groups=defaultdict(list)
for r in rows:groups[(r['variant'],r['task'])].append(r)
assert len(groups)==80 and all(len(v)==5 and len({r['attempt'] for r in v})==5 for v in groups.values())
results={}
for variant in ('react','una_llamada'):
    per=[]
    for (v,task),attempts in sorted(groups.items()):
        if v!=variant:continue
        success=[int(r['success']) for r in attempts]
        tokens=[]
        for r in attempts:
            a=r['agent'];tokens.append(a['tokens_used'] if v=='react' else a['input_tokens']+a['output_tokens'])
        per.append({'task':task,'pass1':statistics.mean(success),'pass_at_5':int(any(success)),
                    'pass_hat_5':int(all(success)),'tokens':statistics.mean(tokens),
                    'seconds':statistics.mean(r['seconds'] for r in attempts)})
    rng=random.Random(27);summary={}
    for key in ('pass1','pass_at_5','pass_hat_5','tokens','seconds'):
        values=[p[key] for p in per];boot=sorted(statistics.mean(rng.choices(values,k=len(values))) for _ in range(2000))
        summary[key]={'mean':statistics.mean(values),'ci':[boot[49],boot[1949]]}
    results[variant]={'tasks':len(per),'attempts':len(per)*5,'summary':summary,'per_task':per}
(root/f'agent_summary_{kind}.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({k:v['summary'] for k,v in results.items()},ensure_ascii=False,indent=2))
