"""Resumen e intervalos pareados del laboratorio de búsqueda con modelo."""
import argparse
import json
import math
from pathlib import Path
import random

def interval(values):
    rng=random.Random(73);draws=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(2000))
    return [draws[49],draws[1949]]

def wilson(success,n,z=1.959963984540054):
    p=success/n;denom=1+z*z/n
    center=(p+z*z/(2*n))/denom
    half=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/denom
    return [max(0.,center-half),min(1.,center+half)]

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--output',required=True)
    args=ap.parse_args();root=Path(args.run);protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    count=protocol['count'];rows={};result={};reference_tasks=None
    for budget in protocol['budgets']:
        rows[budget]={}
        for method in protocol['methods']:
            group=[json.loads((root/f'p{i:04d}-b{budget}-{method}.json').read_text(encoding='utf8')) for i in range(count)]
            if any(row['budget']!=budget or row['method']!=method or row['tokens_spent']>budget
                   or row['tokens_spent']!=sum(c['input']+c['output'] for c in row['calls'])
                   or any(not math.isfinite(c['seconds']) or c['seconds']<0 for c in row['calls'])
                   for row in group):raise ValueError('Protocolo o contabilidad incompatible')
            rows[budget][method]=group
        identities=[[r['task'] for r in rows[budget][method]] for method in protocol['methods']]
        if any(x!=identities[0] for x in identities):raise ValueError('Los problemas no están emparejados')
        if reference_tasks is None:reference_tasks=identities[0]
        elif identities[0]!=reference_tasks:raise ValueError('Los presupuestos usan problemas distintos')
        result[str(budget)]={}
        base=[int(x['solved']) for x in rows[budget]['bon']]
        for method,group in rows[budget].items():
            values=[int(x['solved']) for x in group];diff=[a-b for a,b in zip(values,base)]
            evaluations=sum(c['input']+c['output'] for x in group for c in x['calls'] if c['kind']=='evaluador')
            priors=sum(c['input']+c['output'] for x in group for c in x['calls'] if c['kind']=='prior')
            seconds={kind:sum(c['seconds'] for x in group for c in x['calls'] if c['kind']==kind)
                     for kind in ('solucion','proponente','evaluador','prior')}
            result[str(budget)][method]={'success':sum(values)/count,'wilson_95':wilson(sum(values),count),
                'bootstrap_95':interval(values),
                'difference_vs_bon':sum(diff)/count,'paired_difference_95':interval(diff),
                'mean_tokens':sum(x['tokens_spent'] for x in group)/count,'evaluator_tokens':evaluations,
                'prior_tokens':priors,'model_seconds_by_kind':seconds,
                'calls':sum(len(x['calls']) for x in group)}
    Path(args.output).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(result,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
