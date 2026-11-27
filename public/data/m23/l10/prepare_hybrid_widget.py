"""Publica solo los registros de una campaña híbrida completa."""
import argparse
import hashlib
import json
from pathlib import Path

def digest(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--audit',required=True,help='Auditoría completa emitida por audit_hybrid_modes.py')
    ap.add_argument('--count',type=int,default=200);args=ap.parse_args();root=Path(args.run)
    protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    if protocol['rows']!=[0,args.count-1]:raise ValueError('Cantidad incompatible')
    audit=json.loads(Path(args.audit).read_text(encoding='utf8'))
    if (audit.get('rows')!=3*args.count or audit.get('protocol_sha256')!=digest(root/'protocol.json') or
        audit.get('summary_sha256')!=digest(root/'summary.json') or
        audit.get('auditor_sha256')!=digest(Path(__file__).with_name('audit_hybrid_modes.py'))):
        raise ValueError('Auditoría o fuente incompatibles')
    summary=json.loads((root/'summary.json').read_text(encoding='utf8'));samples={}
    for name in ('sin_pensamiento','pensamiento_256','pensamiento_1024'):
        samples[name]=[]
        for i in range(args.count):
            path=root/f'{i:03d}-{name}.json'
            if audit['records_sha256'].get(path.name)!=digest(path):raise ValueError('Traza modificada tras auditoría')
            row=json.loads(path.read_text(encoding='utf8'))
            if row['problem']!=i or row['condition']!=name:raise ValueError('Traza incompatible')
            samples[name].append({key:row[key] for key in ('problem','level','thought','answer','correct','input_tokens','thought_tokens','answer_tokens','closing_tokens','forced_close','thought_finish_reason','thought_stop_reason','answer_finish_reason','answer_stop_reason','seconds','batch_wall_seconds')})
    Path(args.output).write_text(json.dumps({'summary':summary,'samples':samples},ensure_ascii=False),encoding='utf8')
    print('condiciones completas:',len(samples),'problemas por condición:',args.count)

if __name__=='__main__':main()
