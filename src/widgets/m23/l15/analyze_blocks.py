"""Validez de planes por tamaño; intervalos sobre semillas, no tareas distintas."""
import json
import math
from statistics import mean
import sys


def wilson(k,n,z=1.959963984540054):
    p=k/n;den=1+z*z/n
    center=(p+z*z/(2*n))/den
    half=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
    return [max(0,center-half),min(1,center+half)]


def analyze(rows):
    expected={(n,15000+n*100+repeat*10) for n in range(2,7) for repeat in range(10)}
    keys={(r['n'],r['seed']) for r in rows}
    if len(rows)!=50 or keys!=expected:raise ValueError('incomplete or duplicated conditions')
    groups=[]
    for n in range(2,7):
        subset=[r for r in rows if r['n']==n]
        rates={}
        for name,extract in (
            ('direct',lambda r:r['direct_valid']),
            ('repair',lambda r:r['repaired_valid']),
            ('translated',lambda r:r['model_translation']['valid'] and r['model_translation']['result']['validator']['valid']),
            ('deterministic',lambda r:r['classical']['validator']['valid'])):
            flags=[extract(row) for row in subset]
            if any(type(flag) is not bool for flag in flags):raise ValueError('invalid classification')
            count=sum(flags)
            rates[name]={'success':count/len(flags),'count':count,
                         'interval_95':None if name=='deterministic' else wilson(count,len(flags))}
        groups.append({'n_blocks':n,'n_seeds':len(subset),'rates':rates,
                       'mean_plan_tokens':mean(sum(a['usage']['total_tokens'] for a in r['attempts']) for r in subset),
                       'mean_translation_tokens':mean(r['model_translation']['usage']['total_tokens'] for r in subset)})
    return {'groups':groups,'limitation':'10 sampling seeds for each of five fixed templates; '
            'Wilson intervals describe these repetitions, not variation across distinct tasks; '
            'PDDL parser rejects some equivalent syntax; deterministic planner baseline does not use model translation'}


if __name__=='__main__':
    with open(sys.argv[1],encoding='utf8') as f:lines=[json.loads(line) for line in f]
    result=analyze(lines[1:]);result['metadata']=lines[0]['metadata']
    print(json.dumps(result,ensure_ascii=False,indent=2))
