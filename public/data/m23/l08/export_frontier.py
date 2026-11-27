"""Publica una campaña de frontera completa en JSONL reproducible comprimido."""
import argparse,gzip,hashlib,json,os
from pathlib import Path

def main():
    p=argparse.ArgumentParser();p.add_argument('--run',required=True);p.add_argument('--output',required=True);a=p.parse_args()
    root=Path(a.run);protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    if protocol['count']!=200 or protocol['n'] not in (2,32):raise ValueError('Campaña incompleta o protocolo incompatible')
    lines=[json.dumps({'type':'protocol','data':protocol},ensure_ascii=False,separators=(',',':'))+'\n']
    for i in range(200):
        row=json.loads((root/f'problem-{i:04d}.json').read_text(encoding='utf8'))
        if row['problem']!=i or len(row['samples'])!=protocol['n']:raise ValueError(f'Fila incompatible: {i}')
        lines.append(json.dumps({'type':'problem','data':row},ensure_ascii=False,separators=(',',':'))+'\n')
    target=Path(a.output);target.parent.mkdir(parents=True,exist_ok=True);tmp=target.with_suffix(target.suffix+'.tmp')
    with tmp.open('wb') as raw:
        with gzip.GzipFile(fileobj=raw,mode='wb',mtime=0,filename='') as z:z.write(''.join(lines).encode('utf8'))
    os.replace(tmp,target)
    print('problemas',len(lines)-1,'SHA256',hashlib.sha256(target.read_bytes()).hexdigest())
if __name__=='__main__':main()
