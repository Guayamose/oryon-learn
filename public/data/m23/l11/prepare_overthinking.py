"""Construye el conjunto de la figura a partir de las condiciones ejecutadas."""
import argparse
import json
from pathlib import Path

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--traces',required=True)
    ap.add_argument('--output',required=True)
    ap.add_argument('--count',type=int,default=200)
    args=ap.parse_args();root=Path(args.traces); rows=[]
    for problem in range(args.count):
        conditions={}
        for cap in (256,512,1024):
            row=json.loads((root/f'{problem:03d}-cap{cap}.json').read_text(encoding='utf8'))
            if row['problem']!=problem or row['condition']!=f'cap{cap}':
                raise ValueError('Condición o problema incompatible')
            conditions[str(cap)]={key:row[key] for key in ('thought_tokens','answer_tokens','input_tokens','closing_tokens','correct','forced_close')}
        rows.append({'problem':problem,'level':row['level'],'conditions':conditions})
    Path(args.output).write_text(json.dumps(rows,ensure_ascii=False),encoding='utf8')
    print('problemas',len(rows),'condiciones',len(rows)*3)

if __name__=='__main__':main()
