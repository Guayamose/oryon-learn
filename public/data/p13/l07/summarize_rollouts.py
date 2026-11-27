"""Resume métricas de cuatro despliegues reales con escenas emparejadas."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

p=argparse.ArgumentParser()
p.add_argument('--bc',required=True); p.add_argument('--mixture',required=True)
p.add_argument('--act',required=True); p.add_argument('--diffusion',required=True)
p.add_argument('--out',required=True); p.add_argument('--bootstrap',type=int,default=10000)
args=p.parse_args()
if args.bootstrap<1: raise ValueError('Se necesita al menos una réplica bootstrap')
expected=list(range(20000,20100)); output=[]; series={}
for label,filename in [('BC',args.bc),('Mezcla',args.mixture),('ACT',args.act),('Difusión',args.diffusion)]:
    path=Path(filename); payload=path.read_bytes(); data=json.loads(payload)
    records=data.get('records',data.get('episodes'))
    if not isinstance(records,list) or [r['seed'] for r in records]!=expected:
        raise ValueError(f'{filename}: se exigen las 100 escenas finales emparejadas en orden')
    coverage=[]
    for ep in records:
        value=ep.get('final_coverage',ep.get('coverage'))
        if isinstance(value,list): value=value[-1]
        if value is None: value=ep['trace'][-1]['coverage']
        if not np.isfinite(value) or not 0<=value<=1: raise ValueError(f'{filename}: cobertura inválida')
        coverage.append(float(value))
    success=np.array([bool(r['success']) for r in records]); coverage=np.asarray(coverage)
    k=int(success.sum()); n=len(success); z=1.96; phat=k/n
    center=(phat+z*z/(2*n))/(1+z*z/n)
    radius=z*np.sqrt(phat*(1-phat)/n+z*z/(4*n*n))/(1+z*z/n)
    rng=np.random.default_rng(2026); indices=rng.integers(n,size=(args.bootstrap,n))
    interval=np.quantile(coverage[indices].mean(axis=1),[.025,.975])
    output.append({'policy':label,'sha256':hashlib.sha256(payload).hexdigest(),'successes':k,'episodes':n,
                   'wilson95':[float(max(0,center-radius)),float(min(1,center+radius))],
                   'mean_final_coverage':float(coverage.mean()),'coverage_bootstrap95':interval.tolist(),
                   'model_latency_ms_median':data.get('model_latency_ms_median')})
    series[label]=success.astype(int)
comparisons=[]
for other in ('BC','Mezcla','ACT'):
    delta=series['Difusión']-series[other]
    comparisons.append({'baseline':other,'diffusion_only':int((delta==1).sum()),
                        'baseline_only':int((delta==-1).sum()),'mean_difference':float(delta.mean())})
Path(args.out).write_text(json.dumps({'rows':output,'paired_success':comparisons,'bootstrap_seed':2026,
                                     'bootstrap_replicates':args.bootstrap},ensure_ascii=False,indent=2),encoding='utf-8')
print('Cuatro políticas y 100 escenas emparejadas resumidas')
