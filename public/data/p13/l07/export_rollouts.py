"""Empaqueta solo trazas de despliegues reales y escenas emparejadas."""
import argparse
import json
import math
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('--bc',required=True); p.add_argument('--mixture',required=True)
p.add_argument('--act',required=True); p.add_argument('--diffusion',required=True)
p.add_argument('--out',required=True); p.add_argument('--first-seed',type=int,default=20000)
p.add_argument('--count',type=int,default=5); args=p.parse_args()
if args.count<1: raise ValueError('Se necesita al menos una escena')
output=[]; reference_seeds=None
for name,filename in [('BC',args.bc),('Mezcla',args.mixture),('ACT',args.act),('Difusión',args.diffusion)]:
    document=json.loads(Path(filename).read_text(encoding='utf-8'))
    episodes=document.get('records',document.get('episodes'))
    if not isinstance(episodes,list): raise ValueError(f'{filename}: episodios ausentes')
    if len(episodes)!=100: raise ValueError(f'{filename}: se exigen 100 episodios finales')
    mapping={e['seed']:e for e in episodes}
    if len(mapping)!=len(episodes): raise ValueError(f'{filename}: semillas repetidas')
    seeds=set(mapping)
    if reference_seeds is None: reference_seeds=seeds
    elif seeds!=reference_seeds: raise ValueError(f'{filename}: escenas no emparejadas')
    for seed in range(args.first_seed,args.first_seed+args.count):
        if seed not in mapping: raise ValueError(f'{filename}: falta la escena {seed}')
        ep=mapping[seed]; trace=ep['trace']; coverage=ep.get('coverage')
        if isinstance(coverage,list) and len(coverage)!=len(trace): raise ValueError('Longitud de cobertura incompatible')
        if coverage is not None and not isinstance(coverage,(list,int,float)): raise ValueError('Cobertura incompatible')
        if not trace: raise ValueError(f'{filename}: trayectoria vacía')
        frames=[]
        for i,point in enumerate(trace):
            value=coverage[i] if isinstance(coverage,list) else point.get('coverage')
            if value is None or not 0<=value<=1: raise ValueError('Cobertura inválida')
            if len(point['agent'])!=2 or len(point['object'])!=2 or not all(math.isfinite(float(v)) for v in [*point['agent'],*point['object'],point['angle'],value]):
                raise ValueError(f'{filename}: estado inválido')
            frames.append({'agent':point['agent'],'object':point['object'],
                           'angle':point['angle'],'coverage':value})
        if isinstance(coverage,(int,float)) and (not math.isfinite(coverage) or abs(coverage-frames[-1]['coverage'])>1e-6):
            raise ValueError(f'{filename}: cobertura final distinta de la última trama')
        output.append({'policy':name,'seed':seed,'success':bool(ep['success']),'frames':frames})
Path(args.out).write_text(json.dumps(output,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Episodios reales empaquetados:',len(output))
