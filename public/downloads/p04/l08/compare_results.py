"""Compara modelos solo si fuente, partición y cobertura son idénticas."""
import argparse,json,statistics
from pathlib import Path

p=argparse.ArgumentParser();p.add_argument('results',type=Path,nargs='+');p.add_argument('--output',type=Path,default=Path('comparacion.json'));a=p.parse_args()
reports=[json.loads(path.read_text(encoding='utf8')) for path in a.results]
if any(r.get('status')=='in_progress' or 'identity' not in r for r in reports):raise ValueError('Se requieren resultados finales con identidad')
keys=('sources','split_sha256','eligible_sha256','partition')
baseline=reports[0]['identity']
if baseline.get('eligible_sha256') is None:raise ValueError('La comparación requiere una cobertura común explícita')
for r in reports:
    if any(r['identity'].get(key)!=baseline.get(key) for key in keys):raise ValueError('Fuentes, división o cobertura distintas')
    if r['sizes']!=reports[0]['sizes']:raise ValueError('Tamaños de división distintos')
    if len(r['results'])!=r['seeds'] or sorted(row['seed'] for row in r['results'])!=list(range(r['seeds'])):raise ValueError('Faltan semillas o están duplicadas')
if len({r['seeds'] for r in reports})!=1:raise ValueError('Los modelos no tienen el mismo número de semillas')
summary=[]
for r in reports:
    vals=[row['test']['average_precision'] for row in r['results']]
    summary.append({'model':r['model'],'test_ap_mean':statistics.mean(vals),
                    'test_ap_sd':statistics.stdev(vals) if len(vals)>1 else None,
                    'per_seed':[{'seed':row['seed'],'valid_average_precision':row['valid_average_precision'],
                                 'threshold_selected_on_valid':row['threshold_selected_on_valid'],'test':row['test']} for row in r['results']]})
out={'partition':baseline['partition'],'sources':baseline['sources'],'split_sha256':baseline['split_sha256'],
     'eligible_sha256':baseline['eligible_sha256'],'sizes':reports[0]['sizes'],'models':summary,
     'note':'La desviación entre semillas no es intervalo de confianza de generalización; los intervalos por semilla son condicionales.'}
a.output.write_text(json.dumps(out,indent=2,ensure_ascii=False),encoding='utf8');print(json.dumps(out,indent=2,ensure_ascii=False))
