"""Exporta puntos agregados del barrido sin publicar documentos de validación."""
import hashlib
import json
import sys
from pathlib import Path

path=Path(sys.argv[1])
raw=path.read_bytes()
report=json.loads(raw)
out={'input_sha256':hashlib.sha256(raw).hexdigest(), 'config':report['config'],
     'source':report['source'], 'prediction_before_holdout':report['prediction_before_holdout'],
     'joint_fit':report['fit'], 'limitations':report['limitations'], 'runs':[]}
for item in report['models']:
    out['runs'].append({'id':f"w{item['width']}-l{item['layers']}-s{item['steps']}-seed{item['seed']}",
                        'role':item['role'],'seed':item['seed'],'N':item['N_non_embedding'],
                        'embedding_tied':item['embedding_tied'],'D':item['D_presented_tokens'],
                        'C':item['training_flops_estimate'],'loss':item['validation']['loss_nats_per_token'],
                        'validation_tokens':item['validation']['tokens'],'steps':item['steps']})
target=Path(__file__).with_name('scaling-widget-data-v2.json')
target.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Exportados',len(out['runs']),'puntos medidos')
