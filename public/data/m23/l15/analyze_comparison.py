"""Contraste pareado por familia y tarea de la campaña CSV."""
import json
from collections import Counter, defaultdict
from pathlib import Path
from random import Random
from statistics import mean
import math
import sys


def analyze(rows, draws=2000, seed=15):
    if len({(r['model'],r['revision'],r['device']) for r in rows})!=1:
        raise ValueError('mixed models or devices')
    if any(type(r['correct']) is not bool or not math.isfinite(r['tokens']) or not math.isfinite(r['seconds']) for r in rows):
        raise ValueError('unclassified result or invalid cost')
    by_variant=defaultdict(dict)
    for row in rows:
        key=row['id']; variant=row['variant']
        if variant not in ('react','plan') or key in by_variant[variant]:
            raise ValueError('duplicate or unknown condition')
        by_variant[variant][key]=row
    if set(by_variant)!= {'react','plan'} or set(by_variant['react'])!=set(range(60)) or set(by_variant['plan'])!=set(range(60)):
        raise ValueError('campaign must have 60 paired cases per condition')
    families=defaultdict(list)
    for key in sorted(by_variant['react']):
        a,b=by_variant['react'][key],by_variant['plan'][key]
        if (a['family'],a['expected'],a['model'],a['revision']) != (b['family'],b['expected'],b['model'],b['revision']):
            raise ValueError('conditions do not match')
        families[a['family']].append({'success':int(b['correct'])-int(a['correct']),
                                      'tokens':b['tokens']-a['tokens'],'seconds':b['seconds']-a['seconds']})
    rng=Random(seed); keys=sorted(families); bootstrap={k:[] for k in ('success','tokens','seconds')}
    for _ in range(draws):
        sampled=[]
        for _ in keys:
            values=families[rng.choice(keys)]
            sampled.extend(rng.choice(values) for _ in values)
        for metric in bootstrap:bootstrap[metric].append(mean(x[metric] for x in sampled))
    contrasts={}
    for metric,values in bootstrap.items():
        values.sort()
        contrasts[metric]={'difference_plan_minus_react':mean(x[metric] for group in families.values() for x in group),
                           'bootstrap_95':(values[int(.025*draws)],values[min(draws-1,int(.975*draws))])}
    model,revision,device=next(iter({(r['model'],r['revision'],r['device']) for r in rows}))
    transitions=Counter()
    by_family=defaultdict(lambda:Counter())
    diagnostics={v:Counter() for v in ('react','plan')}
    for key in sorted(by_variant['react']):
        a,b=by_variant['react'][key],by_variant['plan'][key]
        label=('ambos' if a['correct'] and b['correct'] else
               'solo_react' if a['correct'] else 'solo_plan' if b['correct'] else 'ninguno')
        transitions[label]+=1;by_family[a['family']][label]+=1
        for row in (a,b):
            variant=row['variant'];trace=row['trace'] if variant=='react' else row
            attempts=trace['events'] if variant=='react' else trace['attempts']
            diagnostics[variant]['model_calls']+=len(attempts)
            diagnostics[variant]['stop_'+str(trace.get('stop_reason'))]+=1
            if variant=='react':
                diagnostics[variant]['parse_errors']+=sum(str(x.get('observation','')).startswith('parse_error:') for x in attempts)
                diagnostics[variant]['tool_dispatches']+=sum(
                    x.get('action',{}).get('name') in ('query','combine') and x.get('observation')!='repeated_action_limit'
                    for x in attempts)
            else:
                diagnostics[variant]['invalid_plans']+=sum(str(x.get('feedback','')).startswith('Invalid plan:') for x in attempts)
                diagnostics[variant]['graphs_executed']+=sum('execution' in x for x in attempts)
                diagnostics[variant]['successful_nodes_including_cache']+=sum(
                    sum(s=='ok' for s in x['execution']['status'].values()) for x in attempts if 'execution' in x)
    return {'model':model,'revision':revision,'device':device,'paired_contrasts':contrasts,
            'n_tasks':60,'n_families':len(keys),'bootstrap_draws':draws,
            'paired_outcomes':dict(transitions),'paired_outcomes_by_family':{str(k):dict(v) for k,v in by_family.items()},
            'diagnostics':{k:dict(v) for k,v in diagnostics.items()},
            'diagnostics_note':'ReAct cuenta despachos; los nodos correctos del plan incluyen resultados reutilizados y no equivalen a despachos de herramienta.',
            'conditions':{v:{'accuracy':mean(int(r['correct']) for r in group.values()),
                             'mean_tokens':mean(r['tokens'] for r in group.values()),
                             'mean_seconds':mean(r['seconds'] for r in group.values())}
                          for v,group in by_variant.items()},
            'caveat':'Ocho familias sintéticas; los tiempos reflejan carga compartida.'}


if __name__=='__main__':
    path=Path(sys.argv[1] if len(sys.argv)>1 else 'plan-comparison.jsonl')
    rows=[json.loads(line) for line in path.read_text(encoding='utf-8').splitlines()]
    print(json.dumps(analyze(rows),ensure_ascii=False,indent=2))
