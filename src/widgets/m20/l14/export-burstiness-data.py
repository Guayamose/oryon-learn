"""Exporta solo mediciones y metadatos del informe real del laboratorio."""
import hashlib
import json
import math
import sys
from pathlib import Path

source = Path(sys.argv[1])
raw = source.read_bytes()
report = json.loads(raw)
if not isinstance(report.get('train_classes'), int) or report['train_classes'] <= 8:
    raise ValueError('Número de clases de entrenamiento inválido')
if not report.get('runs'):
    raise ValueError('El informe no contiene entrenamientos')
if (not math.isclose(report['icl_chance'], .5, abs_tol=1e-12)
        or not math.isclose(report['iwl_uniform_chance'], 1/report['train_classes'], abs_tol=1e-12)
        or not math.isclose(report['iwl_support_exclusion_chance'], 1/(report['train_classes']-8), abs_tol=1e-12)):
    raise ValueError('Referencias de azar incoherentes con el protocolo')
seen = set()
for run in report['runs']:
    key = (run['burstiness'], run['zipf'], run['seed'])
    if (key in seen or not run.get('checkpoints') or not 0 <= run['burstiness'] <= 1
            or not math.isfinite(run['zipf']) or run['zipf'] < 0 or not isinstance(run['seed'], int)):
        raise ValueError('Configuración repetida o sin mediciones')
    seen.add(key)
    last = -1
    for row in run['checkpoints']:
        if not isinstance(row['step'], int) or row['step'] <= last:
            raise ValueError('Los checkpoints deben estar ordenados y ser únicos')
        last = row['step']
        for metric in ('icl', 'iwl'):
            correct, total = row[metric+'_correct'], row[metric+'_total']
            accuracy, interval = row[metric+'_accuracy'], row[metric+'_wilson_95']
            if not isinstance(correct, int) or not isinstance(total, int) or not 0 <= correct <= total or total == 0:
                raise ValueError('Aciertos o denominador inválidos')
            if not math.isclose(accuracy, correct/total, rel_tol=1e-10, abs_tol=1e-12):
                raise ValueError('Exactitud incoherente con aciertos y total')
            if len(interval) != 2 or not 0 <= interval[0] <= accuracy <= interval[1] <= 1:
                raise ValueError('Intervalo de Wilson inválido')
            z = 1.959963984540054
            den = 1+z*z/total
            center = (accuracy+z*z/(2*total))/den
            margin = z*math.sqrt(accuracy*(1-accuracy)/total+z*z/(4*total*total))/den
            expected = (max(0.,center-margin),min(1.,center+margin))
            if any(not math.isclose(a,b,rel_tol=1e-10,abs_tol=1e-12) for a,b in zip(interval,expected)):
                raise ValueError('Intervalo de Wilson no corresponde al recuento')
            if not math.isclose(row[metric+'_se'],math.sqrt(accuracy*(1-accuracy)/total),rel_tol=1e-10,abs_tol=1e-12):
                raise ValueError('Error estándar incoherente')

selected = {key:report[key] for key in ('source','paper','quick','train_classes','holdout_classes','feature_dim',
             'icl_chance','iwl_uniform_chance','iwl_support_exclusion_chance',
             'features_sha256','labels_sha256','steps','batch','evaluation_episodes','data_seed',
             'evaluation_seed','model','execution','train','icl','iwl','caveat','runs') if key in report}
selected['source_sha256'] = hashlib.sha256(raw).hexdigest()
target = Path(__file__).with_name('burstiness-data.json')
target.write_text(json.dumps(selected,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Exportados',len(selected['runs']),'entrenamientos medidos; SHA-256 de informe',selected['source_sha256'])
