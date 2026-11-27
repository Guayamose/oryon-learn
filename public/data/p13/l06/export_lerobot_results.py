"""Exporta el contraste completo LeRobot: dos tareas, semillas y modos.

Requiere auditorías de checkpoint y de cada evaluación. Los intervalos de la
diferencia remuestrean escenas emparejadas, no inicializaciones de entrenamiento.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

p=argparse.ArgumentParser()
p.add_argument('--root',required=True)
p.add_argument('--out',required=True)
p.add_argument('--compact-root', help='Directorio con los despliegues propios ACT k100 por lote4')
p.add_argument('--compact-summary', default='public/data/p13/l06/bimanual_results.json')
a=p.parse_args()
root=Path(a.root)
rows=[]; paired=[]; compact_comparisons=[]
compact_summary=json.loads(Path(a.compact_summary).read_text(encoding='utf-8')) if a.compact_root else []
for task,label in (('transferencia','transfer'),('insercion','insertion')):
    for seed in (0,1):
        checkpoint=root/f'lerobot-act-{label}-k100-s{seed}.pt'
        checkpoint_audit=json.loads(Path(str(checkpoint)+'.audit.json').read_text(encoding='utf-8'))
        checkpoint_hash=sha(checkpoint)
        if (checkpoint_audit['checkpoint_sha256']!=checkpoint_hash or checkpoint_audit['steps']!=12500 or
            checkpoint_audit['task']!=task or checkpoint_audit['seed']!=seed):
            raise ValueError('Auditoría de checkpoint incompatible')
        outcomes=[]
        for mode in ('open','ensemble'):
            path=Path(str(checkpoint)+f'.{mode}.json')
            audit=json.loads(Path(str(path)+'.audit.json').read_text(encoding='utf-8'))
            source_hash=sha(path)
            if (audit['result_sha256']!=source_hash or audit['checkpoint_sha256']!=checkpoint_hash or
                audit['task']!=task or audit['ensemble']!=(mode=='ensemble') or audit['episodes']!=100):
                raise ValueError('Auditoría de evaluación incompatible')
            with path.open(encoding='utf-8') as f:
                data=json.load(f)
            records=data['records']
            if [r['seed'] for r in records]!=list(range(20000,20100)):
                raise ValueError('Semillas de evaluación incompatibles')
            values=np.asarray([int(r['success']) for r in records],dtype=np.int8)
            if (int(values.sum())!=audit['successes'] or
                any(abs(x-y)>1e-8 for x,y in zip(data['wilson95'],audit['wilson95']))):
                raise ValueError('Conteo o intervalo incompatible')
            rows.append({'implementation':'lerobot-0.3.3','task':task,'chunk':100,'training_seed':seed,
                         'mode':mode,'episodes':100,'successes':int(values.sum()),'wilson95':audit['wilson95'],
                         'checkpoint_sha256':checkpoint_hash,'source_sha256':source_hash})
            if a.compact_root:
                compact_path=Path(a.compact_root)/f'act-{label}-k100-s{seed}.cpu-batch4.{mode}.json'
                summary=next(r for r in compact_summary if r['task']==task and r['chunk']==100 and
                             r['training_seed']==seed and r['mode']==mode)
                compact_hash=sha(compact_path)
                if compact_hash!=summary['source_sha256']:
                    raise ValueError('Huella del resultado compacto incompatible')
                with compact_path.open(encoding='utf-8') as f:
                    compact=json.load(f)
                contract=compact['contract']
                if (contract['task']!=task or contract['ensemble']!=(mode=='ensemble') or
                    contract['device_type']!='cpu' or contract['batch']!=4 or
                    contract['torch']!=data['contract']['torch'] or contract['eval_seed']!=20000 or
                    contract['checkpoint_sha256']!=summary['checkpoint_sha256'] or
                    [r['seed'] for r in compact['records']]!=list(range(20000,20100))):
                    raise ValueError('Contrato compacto incompatible')
                baseline=np.asarray([int(r['success']) for r in compact['records']],dtype=np.int8)
                if int(baseline.sum())!=summary['successes']:
                    raise ValueError('Conteo compacto incompatible')
                diff=values.astype('float64')-baseline.astype('float64')
                rng=np.random.default_rng(2026)
                indices=rng.integers(0,100,size=(10000,100))
                interval=np.quantile(diff[indices].mean(axis=1),[.025,.975])
                compact_comparisons.append({'task':task,'training_seed':seed,'mode':mode,'episodes':100,
                    'compact_successes':int(baseline.sum()),'lerobot_successes':int(values.sum()),
                    'both':int(((baseline==1)&(values==1)).sum()),
                    'compact_only':int(((baseline==1)&(values==0)).sum()),
                    'lerobot_only':int(((baseline==0)&(values==1)).sum()),
                    'neither':int(((baseline==0)&(values==0)).sum()),
                    'lerobot_minus_compact':float(diff.mean()),'bootstrap95':interval.tolist(),
                    'compact_source_sha256':compact_hash,'lerobot_source_sha256':source_hash})
                del compact,baseline
            outcomes.append(values)
            del data,records
        x,y=outcomes
        delta=y.astype('float64')-x.astype('float64')
        rng=np.random.default_rng(2026)
        indices=rng.integers(0,100,size=(10000,100))
        interval=np.quantile(delta[indices].mean(axis=1),[.025,.975])
        paired.append({'task':task,'training_seed':seed,'episodes':100,
                       'both':int(((x==1)&(y==1)).sum()),'open_only':int(((x==1)&(y==0)).sum()),
                       'ensemble_only':int(((x==0)&(y==1)).sum()),'neither':int(((x==0)&(y==0)).sum()),
                       'ensemble_minus_open':float(delta.mean()),'bootstrap95':interval.tolist()})
payload={'scope':'Por red; remuestrea escenas pareadas, no semillas de entrenamiento.',
         'bootstrap_seed':2026,'bootstrap_replicates':10000,'rows':rows,'paired':paired,
         'compact_comparisons':compact_comparisons,
         'comparison_limit':'Arquitectura, normalización y tamaño de lote de inferencia difieren; no aísla una sola causa.'}
Path(a.out).write_text(json.dumps(payload,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Exportadas',len(rows),'condiciones,',len(paired),'pares de modos y',len(compact_comparisons),'contrastes entre implementaciones')
