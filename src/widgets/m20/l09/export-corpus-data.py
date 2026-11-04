"""Exporta solo métricas e IDs opacos del informe del laboratorio, sin texto web."""
import hashlib
import json
import sys
from pathlib import Path

source=Path(sys.argv[1])
raw=source.read_bytes()
report=json.loads(raw)
groups={}
records=[]
for i,row in enumerate(report['records']):
    group=row['dedup_group']
    if group is not None:
        group=groups.setdefault(group, f"grupo-{len(groups):04d}")
    annotation=row.get('llm_annotation')
    records.append({
        'id':f'doc-{i:04d}', 'source':row['source'], 'split':row['split'],
        'bytes':row['redacted_bytes'], 'tokens':row['redacted_tokens'],
        'language':row['language'], 'language_probability':row['language_probability'],
        'quality_score':row['quality_score'], 'label':row['label'] if row['split']!='test' else None,
        'rating':annotation['rating'] if annotation and row['split']!='test' else None,
        'metrics':{'mean_word_length':row['metrics']['mean_word_length']},
        'flags':{k:row['flags'][k] for k in ('heuristic_pass','pii','toxic')},
        'dedup_group':group,
    })
experiment=dict(report['quality_experiment'])
experiment['thresholds']=[{k:v for k,v in item.items() if k!='test'} for item in experiment.get('thresholds',[])]
out={'input_sha256':hashlib.sha256(raw).hexdigest(), 'provenance':report['provenance'],
     'quality_experiment':experiment, 'records':records,
     'privacy':'Solo IDs opacos y métricas; se omiten textos y vistas previas.'}
target=Path(__file__).with_name('corpus-widget-data.json')
target.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Exportados',len(records),'registros sin texto a',target)
