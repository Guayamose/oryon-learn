"""Publica las trazas y métricas de la campaña terminada, sin crear datos sintéticos."""
import argparse
import hashlib
import json
from pathlib import Path

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--traces',required=True);ap.add_argument('--summary',required=True)
    ap.add_argument('--output',required=True);ap.add_argument('--data',required=True);ap.add_argument('--count',type=int,default=200);args=ap.parse_args()
    folder=Path(args.traces);conditions=('cap256','cap512','cap1024','wait1','wait2')
    raw=Path(args.data).read_bytes()
    if hashlib.sha256(raw).hexdigest()!='35dc41080a3680858b27fa7e0533d2d547825316fc5dafe5d316f4ccc5a06132':raise ValueError('Fuente MATH-500 distinta')
    source=[json.loads(line) for line in raw.decode('utf8').splitlines() if line.strip()][:args.count]
    if len(source)!=args.count:raise ValueError('Fuente incompleta')
    summary=json.loads(Path(args.summary).read_text(encoding='utf8'));samples={}
    for condition in conditions:
        if summary[condition]['n']!=args.count:raise ValueError('Resumen incompleto')
        samples[condition]=[]
        for i in range(args.count):
            row=json.loads((folder/f'{i:03d}-{condition}.json').read_text(encoding='utf8'))
            if (row['problem']!=i or row['condition']!=condition or row['unique_id']!=source[i]['unique_id'] or
                row['gold']!=source[i]['answer'] or row['level']!=source[i]['level']):raise ValueError('Traza incompatible')
            samples[condition].append({key:row[key] for key in ('problem','thought','answer','correct','forced_close','injected_waits','thought_tokens','answer_finish_reason')})
    questions=[{'text':r['problem'],'reference':r['answer'],'level':r['level']} for r in source]
    Path(args.output).write_text(json.dumps({'summary':summary,'samples':samples,'questions':questions},ensure_ascii=False),encoding='utf8')
    print('publicadas',args.count,'trazas por condición')

if __name__=='__main__':main()
