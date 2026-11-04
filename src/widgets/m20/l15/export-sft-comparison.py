"""Exporta exclusivamente muestras medidas de un informe SFT del laboratorio.

Uso: python src/widgets/m20/l15/export-sft-comparison.py RUTA/sft-report.json
"""
import hashlib
import json
import sys
from pathlib import Path

source = Path(sys.argv[1])
raw = source.read_bytes()
report = json.loads(raw)
keys = ('quick', 'model', 'revision', 'seed', 'sample_source', 'sample_keys',
        'prompts', 'generation', 'before', 'after', 'snapshots', 'training')
result = {key: report[key] for key in keys}
result['before'] = {'samples': report['before']['samples']}
result['after'] = {'samples': report['after']['samples']}
result['training'] = [{'step': entry['step']} for entry in report['training']]
count = len(result['prompts'])
if not count or len(result['sample_keys']) != count:
    raise ValueError('Faltan prompts o identificadores de evaluación')
for group in [result['before'], result['after'], *result['snapshots']]:
    if len(group['samples']) != count:
        raise ValueError('Los checkpoints no contienen las mismas consultas')
    for sample in group['samples']:
        if not isinstance(sample['text'], str) or not isinstance(sample['token_ids'], list):
            raise ValueError('Respuesta o IDs ausentes')
        if not isinstance(sample['verification']['available'], bool):
            raise ValueError('Falta la disponibilidad de verificadores')
result['source_sha256'] = hashlib.sha256(raw).hexdigest()
target = Path(__file__).with_name('sft-comparison-data.json')
target.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('Exportado:', target, 'prompts:', count, 'checkpoints:', len(result['snapshots']),
      'SHA-256 origen:', result['source_sha256'])
