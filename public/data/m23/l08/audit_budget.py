"""Contrasta los registros originales con las 200 filas fuente, sin inferir etiquetas."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path

CONDITIONS={'cap256':(256,0),'cap512':(512,0),'cap1024':(1024,0),'wait1':(1024,1),'wait2':(1024,2)}
DATA_SHA='35dc41080a3680858b27fa7e0533d2d547825316fc5dafe5d316f4ccc5a06132'

def main():
    p=argparse.ArgumentParser();p.add_argument('--traces',required=True);p.add_argument('--data',required=True);p.add_argument('--output',required=True)
    p.add_argument('--caps-only',action='store_true',help='Audita los tres topes cuando aún se generan las condiciones de espera')
    args=p.parse_args();folder=Path(args.traces);raw=Path(args.data).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=DATA_SHA:raise ValueError('Datos MATH-500 distintos')
    source=[json.loads(line) for line in raw.decode('utf8').splitlines() if line.strip()][:200]
    protocol=json.loads((folder/'protocol.json').read_text(encoding='utf8'))
    if (len(source)!=200 or protocol['rows']!=[0,199] or
        protocol.get('data_sha256',DATA_SHA)!=DATA_SHA or
        protocol['data_revision']!='6e4ed1a2a79af7d8630a6b768ec859cb5af4d3be'):
        raise ValueError('Protocolo o fuente incompletos')
    result={}
    for condition,(cap,waits) in CONDITIONS.items():
        if args.caps_only and not condition.startswith('cap'):continue
        if protocol['conditions'][condition]!=[cap,waits]:raise ValueError('Condición distinta')
        counts=Counter();ids=set()
        for i,row in enumerate(source):
            record=json.loads((folder/f'{i:03d}-{condition}.json').read_text(encoding='utf8'))
            if any(record[key]!=expected for key,expected in {'problem':i,'condition':condition,'unique_id':row['unique_id'],
                   'subject':row['subject'],'level':row['level'],'gold':row['answer']}.items()):
                raise ValueError(f'Identidad incoherente: {condition}, {i}')
            if record['unique_id'] in ids:raise ValueError('Identificador repetido')
            ids.add(record['unique_id'])
            if record['correct'] is not None and type(record['correct']) is not bool:raise ValueError('Etiqueta inválida')
            if type(record['forced_close']) is not bool or not isinstance(record['thought'],str) or not isinstance(record['answer'],str):
                raise ValueError('Traza inválida')
            for field in ('input_tokens','thought_tokens','answer_tokens','injected_tokens','injected_waits','closing_tokens'):
                if type(record[field]) is not int or record[field]<0:raise ValueError('Conteo inválido')
            if record['thought_tokens']>cap or record['injected_waits']>waits:raise ValueError('Condición no respetada')
            counts['correct']+=record['correct'] is True;counts['abstentions']+=record['correct'] is None
            counts['forced_close']+=record['forced_close'];counts['actual_waits']+=record['injected_waits']
            counts['thought_tokens']+=record['thought_tokens'];counts['answer_tokens']+=record['answer_tokens']
        result[condition]={'n':len(ids),**counts}
    Path(args.output).write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf8')
    print(json.dumps(result,indent=2,ensure_ascii=False))

if __name__=='__main__':main()
