"""Extrae las mediciones del informe de reanudación para el interactivo."""
import hashlib
import json
import sys
from pathlib import Path

source = Path(sys.argv[1])
raw = source.read_bytes()
report = json.loads(raw)
assert report['quick'] and report['resume_equal']
assert [e['step'] for e in report['resumed_events']] == [2, 4]
events = [{k: event[k] for k in ('step', 'tokens', 'phase', 'validation', 'choices', 'sample')}
          for event in report['resumed_events']]
out = {'source_sha256': hashlib.sha256(raw).hexdigest(), 'manifest_sha256': report['manifest_sha256'],
       'parameters': report['parameters'], 'seed': 2007, 'resume_equal': report['resume_equal'], 'events': events}
Path(__file__).with_name('checkpoint-quick.json').write_text(
    json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('Checkpoints extraídos:', [e['step'] for e in events])
