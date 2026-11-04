"""Publica firmas y similitudes del laboratorio, sin el texto del corpus."""
import hashlib
import json
import sys
from pathlib import Path

source=Path(sys.argv[1])
raw=source.read_bytes()
report=json.loads(raw)
widget=report['widget']
out={'input_sha256':hashlib.sha256(raw).hexdigest(), 'source_sha256':report['source_sha256'],
     'source_records_sha256':report['source_records_sha256'], 'config':report['config'],
     'note':report['note'], 'nodes':widget['nodes'], 'pairs':widget['pairs'],
     'pair_format':widget['pair_format']}
target=Path(__file__).with_name('corpus-graph-data.json')
target.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Exportados',len(out['nodes']),'nodos y',len(out['pairs']),'pares sin texto')
