"""Extrae métricas agregadas de la ablación sin publicar documentos."""
import hashlib
import json
import sys
from pathlib import Path

source=Path(sys.argv[1])
raw=source.read_bytes()
report=json.loads(raw)
out={k:report[k] for k in ('description','quality_cutoff_fixed','validation_selected_cutoff',
                            'train_documents','filtered_documents','evaluation_max_characters',
                            'stream_tokens','tokenizer_sha256','source_sha256','config')}
out['input_sha256']=hashlib.sha256(raw).hexdigest()
out['test_documents']=report['evaluation_sets']['test_all']['documents']
out['test_retained_documents']=report['evaluation_sets']['test_retained']['documents']
out['test_excluded_documents']=report['evaluation_sets']['test_excluded']['documents']
out['tokenizer_training']=report['tokenizer_training']
out['outcomes']=[{'seed':x['seed'],'condition':x['condition'],'initial_sha256':x['initial_sha256'],
                  'test':x['evaluation']['test_all'],'arc_correct':x['arc_easy']['correct'],
                  'arc_total':x['arc_easy']['n'],'train_tokens_seen':x['train_tokens_seen'],
                  'parameters':x['parameters']} for x in report['outcomes']]
target=Path(__file__).with_name('ablation-widget-v2.json')
target.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Exportadas',len(out['outcomes']),'mediciones agregadas a',target)
