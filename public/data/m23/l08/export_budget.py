"""Exporta las cinco condiciones completas auditadas a JSONL comprimido reproducible."""
import argparse,gzip,hashlib,json,os
from pathlib import Path

CONDITIONS=('cap256','cap512','cap1024','wait1','wait2')
def main():
    p=argparse.ArgumentParser();p.add_argument('--traces',required=True);p.add_argument('--output',required=True);a=p.parse_args()
    root=Path(a.traces);protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    if protocol['rows']!=[0,199] or set(protocol['conditions'])!=set(CONDITIONS):raise ValueError('Protocolo incompatible')
    lines=[];identities={}
    for name in CONDITIONS:
        for i in range(200):
            row=json.loads((root/f'{i:03d}-{name}.json').read_text(encoding='utf8'))
            if row['problem']!=i or row['condition']!=name:raise ValueError('Fila incompatible')
            identities.setdefault(i,row['unique_id'])
            if identities[i]!=row['unique_id']:raise ValueError('Problemas no emparejados')
            lines.append(json.dumps(row,ensure_ascii=False,separators=(',',':'))+'\n')
    if len(set(identities.values()))!=200:raise ValueError('Identificadores repetidos')
    target=Path(a.output);target.parent.mkdir(parents=True,exist_ok=True);temporary=target.with_suffix(target.suffix+'.tmp')
    with temporary.open('wb') as raw:
        with gzip.GzipFile(fileobj=raw,mode='wb',mtime=0,filename='') as z:z.write(''.join(lines).encode('utf8'))
    os.replace(temporary,target)
    print('trazas',len(lines),'SHA256',hashlib.sha256(target.read_bytes()).hexdigest())
if __name__=='__main__':main()
