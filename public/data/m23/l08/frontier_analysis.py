"""Frontera para registros emparejados, con voto y oráculo de respuesta final."""
import argparse
from collections import Counter
import json
from pathlib import Path
import random

def load(folder,count):
    root=Path(folder);protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    if protocol['count']!=count:raise ValueError('Campaña incompleta')
    records=[json.loads((root/f'problem-{i:04d}.json').read_text(encoding='utf8')) for i in range(count)]
    if any(r['problem']!=i or len(r['samples'])!=protocol['n'] for i,r in enumerate(records)):raise ValueError('Registros incompletos')
    return protocol,records

def interval(values,replicas=2000):
    rng=random.Random(73);draws=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(replicas))
    return [draws[49],draws[1949]]

def full_batches_seconds(samples):
    """Devuelve tiempo solo si el subconjunto contiene lotes completos medidos."""
    if all('batch_index' not in s and isinstance(s.get('seconds'),(int,float)) for s in samples):
        return sum(s['seconds'] for s in samples)
    groups={}
    for s in samples:
        if not all(key in s for key in ('batch_index','batch_size','batch_wall_seconds')):return None
        groups.setdefault(s['batch_index'],[]).append(s)
    total=0.
    for group in groups.values():
        if len(group)!=group[0]['batch_size'] or len({s['batch_wall_seconds'] for s in group})!=1:return None
        total+=group[0]['batch_wall_seconds']
    return total

def evaluate(records,k,start=0):
    coverage=[];votes=[];cost=[];seconds=[];abstentions=0
    for r in records:
        samples=r['samples'][start:start+k];known=[x['answer'] for x in samples if x['answer'] is not None]
        if len(samples)!=k:raise ValueError('Muestras reservadas insuficientes')
        abstentions+=len(samples)-len(known)
        coverage.append(int(any(x['correct']==1 for x in samples)))
        counts=Counter(known)
        # Empate resuelto por la primera respuesta observada, sin usar el gold.
        selected=max(known,key=lambda x:counts[x]) if known else None
        votes.append(int(selected is not None and selected==r['reference']))
        cost.append(2*r['parameters']*sum(x['input_tokens']+x['output_tokens'] for x in samples))
        seconds.append(full_batches_seconds(samples))
    mean=lambda xs:sum(xs)/len(xs)
    return {'k':k,'oracle':mean(coverage),'oracle_ci':interval(coverage),'vote':mean(votes),'vote_ci':interval(votes),
            'mean_estimated_flops':mean(cost),'mean_seconds':mean(seconds) if all(s is not None for s in seconds) else None,
            'extraction_abstentions':abstentions}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',action='append',required=True,help='nombre=ruta')
    ap.add_argument('--output',required=True);ap.add_argument('--count',type=int,default=200)
    ap.add_argument('--grid',action='append',required=True,help='nombre=máximo k en comparación de FLOPs')
    ap.add_argument('--pilot-model',help='Nombre del modelo cuyos cuatro primeros intentos estiman dificultad')
    args=ap.parse_args();results={};canonical=None; campaigns={}
    grid={name:int(n) for name,n in (spec.split('=',1) for spec in args.grid)}
    for spec in args.run:
        name,path=spec.split('=',1);protocol,records=load(path,args.count)
        if name not in grid or not 1<=grid[name]<=protocol['n']:raise ValueError('Rejilla inválida')
        identity=[(r['question'],r['reference']) for r in records]
        if canonical is None:canonical=identity
        elif canonical!=identity:raise ValueError('Problemas no emparejados')
        ks=[k for k in (1,2,4,5,8,10,16,32,64) if k<=grid[name]]
        campaigns[name]=(protocol,records)
        if len({r['parameters'] for r in records})!=1:raise ValueError('El número de parámetros cambia entre registros')
        measured_time=[evaluate(records,k) for k in (1,2,4,5,8,10,16,32,64) if k<=protocol['n']]
        measured_time=[point for point in measured_time if point['mean_seconds'] is not None]
        results[name]={'protocol':protocol,'parameters':records[0]['parameters'],
                       'curve':[evaluate(records,k) for k in ks],'time_curve':measured_time}
    if args.pilot_model:
        if args.pilot_model not in campaigns or grid[args.pilot_model]<=4:raise ValueError('Piloto inválido o insuficientes muestras')
        pilot=campaigns[args.pilot_model][1]
        easy=[i for i,r in enumerate(pilot) if sum(x['correct']==1 for x in r['samples'][:4])>=2]
        hard=[i for i in range(args.count) if i not in set(easy)]
        for name,(_,records) in campaigns.items():
            start=4 if name==args.pilot_model else 0
            # El máximo reservado es un punto real aunque no sea potencia de dos:
            # por ejemplo, 28 evaluaciones tras gastar cuatro de un lote de 32.
            ks=sorted({k for k in (1,2,4,5,8,10,16,32,64,grid[name]-start) if k<=grid[name]-start})
            groups={}
            for label,indices in [('easy',easy),('hard',hard)]:
                if not indices:
                    groups[label]=None;continue
                probe_flops=sum(2*pilot[i]['parameters']*sum(x['input_tokens']+x['output_tokens'] for x in pilot[i]['samples'][:4]) for i in indices)/len(indices)
                curve=[evaluate([records[i] for i in indices],k,start=start) for k in ks]
                for point in curve:
                    point['pilot_flops']=probe_flops
                    point['mean_estimated_flops']+=probe_flops
                    # El sondeo usa parte de un lote mayor: su tiempo aislado no fue medido.
                    point['mean_seconds']=None
                groups[label]={'n':len(indices),'curve':curve}
            results[name]['by_difficulty']=groups
    overlap={}
    for label in ('all','easy','hard'):
        groups=[{'curve':model['curve']} if label=='all' else model.get('by_difficulty',{}).get(label) for model in results.values()]
        if any(not group or not group['curve'] for group in groups):overlap[label]=None;continue
        ranges=[(min(p['mean_estimated_flops'] for p in g['curve']),max(p['mean_estimated_flops'] for p in g['curve'])) for g in groups]
        bounds=[max(lo for lo,_ in ranges),min(hi for _,hi in ranges)]
        overlap[label]=bounds if bounds[0]<=bounds[1] else None
    output={'models':results,'compute_overlap':overlap,'grid':grid,
            'difficulty_rule':'Piloto: al menos 2 aciertos en primeras 4 muestras del modelo de sondeo; esas cuatro se reservan únicamente en su propia curva.' if args.pilot_model else None,
            'caveats':'Oráculo usa la referencia; voto no y empata por primera respuesta observada. FLOPs estimados incluyen entrada repetida, no atención ni verificador. Segundos solo para lotes completos medidos, de backends y tamaños de lote distintos; no aislan efecto de tamaño. En subgrupos, FLOPs incluyen las cuatro muestras de sondeo.'}
    Path(args.output).write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
    print('modelos',list(results),'problemas',args.count,'rejilla',grid)

if __name__=='__main__':main()
