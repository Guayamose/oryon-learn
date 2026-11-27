"""Resumen por condición y bootstrap jerárquico de familias y peticiones."""
import argparse
from collections import defaultdict
import json
import math
import random


def interval(rows, score, draws=2000, seed=12):
    groups=defaultdict(list)
    for row in rows: groups[row['family']].append(row)
    if len(groups)<2: raise ValueError('se necesitan al menos dos familias')
    rng=random.Random(seed); families=sorted(groups); means=[]
    for _ in range(draws):
        selected=[rng.choice(families) for _ in families]
        samples=[score(rng.choice(groups[f])) for f in selected for _ in groups[f]]
        means.append(sum(samples)/len(samples))
    means.sort()
    return [means[int(.025*draws)],means[min(draws-1,int(.975*draws))]]


def analyze(path, expected=150):
    with open(path,encoding='utf-8') as stream: lines=[json.loads(line) for line in stream]
    if not lines or 'metadata' not in lines[0]: raise ValueError('sin metadatos')
    grouped=defaultdict(list)
    for row in lines[1:]: grouped[(row['mode'],row['constrained'])].append(row)
    result=[]
    for mode in ('8','60','60-retrieved'):
        for constrained in (False,True):
            rows=grouped[(mode,constrained)]
            if len(rows)!=expected or {r['id'] for r in rows}!=set(range(expected)):
                raise ValueError(f'condición incompleta: {mode}, {constrained}')
            metrics={}
            for stage in ('initial','final'):
                for name in ('valid','correct_name','exact'):
                    key=f'{stage}_{name}'
                    fn=lambda row,s=stage,n=name: int(row[s][n])
                    metrics[key]={'rate':sum(fn(r) for r in rows)/len(rows),
                                  'interval_95':interval(rows,fn)}
            for row in rows:
                if not isinstance(row.get('seconds'),(int,float)) or not math.isfinite(row['seconds']) or row['seconds']<0:
                    raise ValueError('missing campaign duration')
                if not row.get('attempts') or any(type(a.get('usage',{}).get(k)) is not int or a['usage'][k]<0
                                                  for a in row['attempts'] for k in ('prompt_tokens','completion_tokens')):
                    raise ValueError('missing token usage')
            result.append({'mode':mode,'constrained':constrained,'n':len(rows),
                           'families':len({r['family'] for r in rows}),'metrics':metrics,
                           'mean_seconds':sum(r['seconds'] for r in rows)/len(rows),
                           'mean_attempts':sum(len(r['attempts']) for r in rows)/len(rows),
                           'mean_prompt_tokens':sum(sum(a['usage']['prompt_tokens'] for a in r['attempts']) for r in rows)/len(rows),
                           'mean_completion_tokens':sum(sum(a['usage']['completion_tokens'] for a in r['attempts']) for r in rows)/len(rows),
                           'recall_expected_tool':sum(r['retrieved'] for r in rows)/len(rows)})
    paired=[]
    for mode in ('8','60','60-retrieved'):
        for constrained in (False,True):
            rows=grouped[(mode,constrained)]
            delta=lambda row:int(row['final']['exact'])-int(row['initial']['exact'])
            paired.append({'mode':mode,'comparison':'repair','constrained':constrained,
                           'difference':sum(delta(r) for r in rows)/len(rows),
                           'interval_95':interval(rows,delta)})
        a={r['id']:r for r in grouped[(mode,False)]}
        b={r['id']:r for r in grouped[(mode,True)]}
        if a.keys()!=b.keys() or any(a[i]['family']!=b[i]['family'] for i in a):
            raise ValueError('las condiciones no están emparejadas')
        pairs=[{'family':a[i]['family'],'delta':int(b[i]['initial']['exact'])-int(a[i]['initial']['exact'])} for i in a]
        paired.append({'mode':mode,'comparison':'constrained_minus_unconstrained_initial',
                       'difference':sum(r['delta'] for r in pairs)/len(pairs),
                       'interval_95':interval(pairs,lambda r:r['delta'])})
    for constrained in (False,True):
        for left,right,label in (('60-retrieved','60','retrieved_minus_60_initial'),
                                 ('60','8','60_minus_8_initial')):
            a={r['id']:r for r in grouped[(left,constrained)]}
            b={r['id']:r for r in grouped[(right,constrained)]}
            if a.keys()!=b.keys() or any(a[i]['family']!=b[i]['family'] for i in a):
                raise ValueError('las condiciones de catálogo no están emparejadas')
            pairs=[{'family':a[i]['family'],'delta':int(a[i]['initial']['exact'])-int(b[i]['initial']['exact'])} for i in a]
            paired.append({'mode':left,'comparison':label,'constrained':constrained,
                           'difference':sum(r['delta'] for r in pairs)/len(pairs),
                           'interval_95':interval(pairs,lambda r:r['delta'])})
    return {'metadata':lines[0]['metadata'],'conditions':result,'paired':paired,
            'interval':'bootstrap 2000: familias con reemplazo y peticiones dentro de familia; condicionado a esta batería'}


if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('path'); args=parser.parse_args()
    print(json.dumps(analyze(args.path),indent=2,ensure_ascii=False))
