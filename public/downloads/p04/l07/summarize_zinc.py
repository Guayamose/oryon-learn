"""Genera tablas Markdown a partir del informe final de zinc_gps.py."""
import argparse
import json
import math
import statistics
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('report', type=Path, help='JSON final de zinc_gps.py')
args = p.parse_args()
data = json.loads(args.report.read_text(encoding='utf8'))
if data.get('status') == 'in_progress' or not all(k in data for k in ('summary', 'results', 'comparisons', 'seed_count')):
    raise ValueError('Se necesita un informe final completo')
if set(data['summary']) != set(data['results']):
    raise ValueError('Las variantes del resumen y de los resultados no coinciden')
if any(sorted(row['seed'] for row in rows) != list(range(data['seed_count'])) for rows in data['results'].values()):
    raise ValueError('Faltan resultados de semillas o hay semillas duplicadas')
for variant, rows in data['results'].items():
    values = [row['test_mae'] for row in rows]
    if not values or not all(math.isfinite(v) for v in values):
        raise ValueError('Hay MAE ausentes o no finitas')
    summary = data['summary'][variant]
    if not math.isclose(summary['mean'], statistics.mean(values), rel_tol=1e-9, abs_tol=1e-12):
        raise ValueError('La media no coincide con las semillas')
    if len(values) > 1 and not math.isclose(summary['sd'], statistics.stdev(values), rel_tol=1e-9, abs_tol=1e-12):
        raise ValueError('La desviación no coincide con las semillas')

def fmt(value):
    if value is None:
        return 'no definido'
    return f'{value:.2e}' if 0 < abs(value) < .00005 else f'{value:.5f}'

print('| Variante | Semillas | MAE media de test | Desviación muestral |')
print('|---|---:|---:|---:|')
for variant, summary in data['summary'].items():
    print(f"| {variant} | {data['seed_count']} | {fmt(summary['mean'])} | {fmt(summary['sd'])} |")
print('\n| Diferencia pareada | Media | IC t 95 % sin ajuste | p bruto | p Holm | Significativa a 0.05 |')
print('|---|---:|---:|---:|---:|---|')
for row in data['comparisons']:
    interval = row['ci95']
    interval_text = 'no definido' if interval is None else f'[{fmt(interval[0])}, {fmt(interval[1])}]'
    decision = row['significant_005']
    decision_text = 'no definido' if decision is None else ('sí' if decision else 'no')
    print(f"| {row['comparison']} | {fmt(row['mean_difference'])} | {interval_text} | {fmt(row['p_raw'])} | {fmt(row['p_holm'])} | {decision_text} |")
print('\nLos intervalos individuales no son simultáneos; Holm ajusta los valores p de la familia indicada.')
