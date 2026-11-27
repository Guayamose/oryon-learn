"""Contrastes emparejados por escena a partir de la exportación completa.

Los intervalos remuestrean escenas, no entrenamientos independientes.
"""
import argparse
import json
from pathlib import Path
import numpy as np

p=argparse.ArgumentParser()
p.add_argument('--input',required=True)
p.add_argument('--out',required=True)
a=p.parse_args()
d=json.loads(Path(a.input).read_text(encoding='utf-8'))
stats=d['statistics']
models=['SmolVLA base','SmolVLA ajustado','Difusión textual']
instructions=[
 'Empuja la T hasta la meta azul', 'Empuja la T hasta la meta naranja',
 'Lleva la T al objetivo azul', 'Lleva la T al objetivo naranja',
 'Primero empuja la T a la meta azul y después a la naranja',
 'Primero empuja la T a la meta naranja y después a la azul',
]
if len(stats)!=18 or d['evaluation_seeds']!=[70000,70099]:
    raise ValueError('La batería no está completa')
index={(r['model'],r['instruction']):r for r in stats}
if set(index)!={(m,i) for m in models for i in instructions}:
    raise ValueError('Faltan o sobran condiciones')
for row in stats:
    if (row['total']!=100 or len(row['success_by_seed'])!=100 or
        any(v not in (0,1) for v in row['success_by_seed']) or
        sum(row['success_by_seed'])!=row['successes']):
        raise ValueError('Conteos incompatibles')

def compare(label,left,right):
    x=np.asarray(left['success_by_seed'],dtype=np.int8)
    y=np.asarray(right['success_by_seed'],dtype=np.int8)
    delta=y.astype('float64')-x.astype('float64')
    rng=np.random.default_rng(2026)
    indices=rng.integers(0,100,size=(10000,100))
    lo,hi=np.quantile(delta[indices].mean(axis=1),[.025,.975])
    return {'comparison':label,'left_model':left['model'],'left_instruction':left['instruction'],
            'right_model':right['model'],'right_instruction':right['instruction'],
            'left_successes':int(x.sum()),'right_successes':int(y.sum()),'episodes':100,
            'both':int(((x==1)&(y==1)).sum()),'left_only':int(((x==1)&(y==0)).sum()),
            'right_only':int(((x==0)&(y==1)).sum()),'neither':int(((x==0)&(y==0)).sum()),
            'right_minus_left':float(delta.mean()),'bootstrap95':[float(lo),float(hi)],
            'left_source_sha256':left['source_sha256'],'right_source_sha256':right['source_sha256']}

rows=[]
for instruction in instructions:
    rows.append(compare('ajuste',index[(models[0],instruction)],index[(models[1],instruction)]))
    rows.append(compare('especialista frente a ajuste',index[(models[1],instruction)],index[(models[2],instruction)]))
for model in models:
    rows.append(compare('metas literales',index[(model,instructions[0])],index[(model,instructions[1])]))
    for literal,paraphrase in ((0,2),(1,3)):
        rows.append(compare('paráfrasis',index[(model,instructions[literal])],index[(model,instructions[paraphrase])]))
    rows.append(compare('orden de composición',index[(model,instructions[4])],index[(model,instructions[5])]))
payload={'scope':'Una réplica por política; intervalos por escenas emparejadas, no variación entre entrenamientos.',
         'bootstrap_seed':2026,'bootstrap_replicates':10000,'rows':rows}
Path(a.out).write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Contrastes emparejados:',len(rows))
