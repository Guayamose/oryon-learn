"""Reconstruye una campaña publicada de frontera para auditar y reanalizar."""
import argparse,gzip,json,os
from pathlib import Path

def main():
    p=argparse.ArgumentParser();p.add_argument('--archive',required=True);p.add_argument('--output',required=True);a=p.parse_args()
    with gzip.open(a.archive,'rt',encoding='utf8') as f:items=[json.loads(line) for line in f if line.strip()]
    if len(items)!=201 or items[0].get('type')!='protocol':raise ValueError('Archivo incompleto')
    protocol=items[0]['data']
    if protocol['count']!=200 or protocol['n'] not in (2,32):raise ValueError('Protocolo incompatible')
    for i,item in enumerate(items[1:]):
        row=item.get('data',{})
        if item.get('type')!='problem' or row.get('problem')!=i or len(row.get('samples',[]))!=protocol['n']:
            raise ValueError(f'Fila incompatible: {i}')
    out=Path(a.output);out.mkdir(parents=True,exist_ok=True)
    entries=[(out/'protocol.json',protocol)]+[(out/f'problem-{i:04d}.json',item['data']) for i,item in enumerate(items[1:])]
    for path,value in entries:
        if path.exists() and json.loads(path.read_text(encoding='utf8'))!=value:raise ValueError(f'Archivo previo diferente: {path.name}')
    for path,value in entries:
        if not path.exists():
            tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(value,ensure_ascii=False),encoding='utf8');os.replace(tmp,path)
    print('importados',len(items)-1,'problemas')
if __name__=='__main__':main()
