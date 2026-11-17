"""Escribir un plan fechado antes de estimar; no demostrar registro externo."""
import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path


def write_plan(path):
    plan = {
        'created_at_utc': datetime.now(timezone.utc).isoformat(),
        'scope': 'Ejemplo educativo; no constituye un registro público ni afirma prioridad histórica.',
        'question': 'Efecto del programa NSW en ingresos reales de 1978 para participantes de la submuestra Dehejia-Wahba.',
        'estimand': 'ATT de la participación en NSW para los tratados de la submuestra, en dólares de 1978.',
        'data': 'NSW tratados y controles experimentales, y PSID controles; archivos publicados por Dehejia y Wahba.',
        'main': 'AIPW para ATT con propensity logístico y resultado lineal en controles; benchmark diferencia experimental en ingresos de 1978.',
        'covariates': ['age','education','black','hispanic','married','nodegree','re74','re75'],
        'diagnostics': ['balance y solapamiento','comparación con benchmark experimental','sensibilidad a confusión no medida'],
        'inference': 'Bootstrap de 200 réplicas por grupo con semilla 201; reportar intervalos percentiles y réplicas fallidas.',
        'overlap': 'Estimación principal sin recorte; sensibilidad con propensity entre 0.05 y 0.95, declarando cambio de población.',
        'assumptions': ['consistencia','positividad para tratados','ausencia de confusión no medida en comparación observacional','comparabilidad de medición'],
        'changes': 'Cualquier desviación posterior se registra con fecha y motivo, como exploratoria si procede.',
    }
    content = (json.dumps(plan, ensure_ascii=False, indent=2)+'\n').encode('utf8')
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('xb') as file:
        file.write(content)
    return hashlib.sha256(content).hexdigest()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', default='preanalysis_plan.json')
    args = parser.parse_args()
    print('Plan creado:', args.out, 'SHA-256:', write_plan(args.out))
