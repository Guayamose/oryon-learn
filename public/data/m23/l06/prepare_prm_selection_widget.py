"""Publica el resumen solo tras la auditoría y cotejo de hashes."""
import argparse
import hashlib
import json
from pathlib import Path

def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--audit',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args();run=Path(args.run)
    checked=json.loads(Path(args.audit).read_text(encoding='utf8'))
    if (checked.get('problems')!=200 or checked.get('candidates')!=1600 or
        checked.get('protocol_sha256')!=digest(run/'protocol.json') or
        checked.get('summary_sha256')!=digest(run/'summary.json') or
        checked.get('auditor_sha256')!=digest(Path(__file__).with_name('audit_prm_selection.py'))):
        raise ValueError('Auditoría incompatible')
    for i in range(200):
        file=run/f'p{i:04d}.json'
        if checked['group_sha256'].get(file.name)!=digest(file):raise ValueError('Grupo modificado tras la auditoría')
    output={'summary':json.loads((run/'summary.json').read_text(encoding='utf8')),
            'problems':200,'candidates_per_problem':8,'audit_sha256':digest(args.audit)}
    Path(args.output).write_text(json.dumps(output,ensure_ascii=False),encoding='utf8')
    print('Resumen PRM/ORM auditado preparado para el widget')

if __name__=='__main__':main()
