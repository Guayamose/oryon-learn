"""Análisis suplementario fijado de antemano, sin modificar recompensa ni entrenamiento.

Cuenta una expresión válida antes del primer signo igual dentro de una única
etiqueta answer. No comprueba que las igualdades posteriores sean verdaderas.
"""
import argparse
import hashlib
import json
from pathlib import Path
import random
import re
import countdown

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def first_expression_correct(text,numbers,target):
    matches=re.findall(r'<answer>\s*(.*?)\s*</answer>',text,re.S)
    if len(matches)!=1:return False
    text=matches[0].strip().translate(str.maketrans({'×':'*','÷':'/','−':'-','（':'(','）':')'}))
    if '=' in text:text=text.split('=',1)[0].strip()
    try:value=countdown.evaluate_expression(text,numbers)
    except (ValueError,ArithmeticError,TypeError,SyntaxError):return False
    return value is not None and value==target

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--base',required=True);ap.add_argument('--trained',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args()
    folders=[Path(args.base),Path(args.trained)]
    protocols=[json.loads((p/'protocol.json').read_text(encoding='utf8')) for p in folders]
    if protocols[0]['adapter_sha256'] is not None or protocols[1]['adapter_sha256'] is None:
        raise ValueError('Se requieren base y adaptador, en ese orden')
    if any({k:v for k,v in x.items() if k!='adapter_sha256'}!={k:v for k,v in protocols[0].items() if k!='adapter_sha256'} for x in protocols[1:]):
        raise ValueError('Las evaluaciones no comparten protocolo')
    count=protocols[0]['count'];n=protocols[0]['samples']
    _,tasks=countdown.make_tasks(300,200);tasks=tasks[:count];results=[]
    for p in folders:
        problems=[]
        for i,task in enumerate(tasks):
            row=json.loads((p/f'test-{i:04d}.json').read_text(encoding='utf8'))
            if row['task']!=task or len(row['samples'])!=n:raise ValueError('Muestra incompatible o incompleta')
            strict=[int(s['correct']) for s in row['samples']]
            alternate=[int(first_expression_correct(s['text'],task['numbers'],task['target'])) for s in row['samples']]
            problems.append({'strict':sum(strict)/n,'alternate_first_expression':sum(alternate)/n,
                             'additional':sum(a and not b for a,b in zip(alternate,strict))/n})
        results.append(problems)
    paired=[b['alternate_first_expression']-a['alternate_first_expression'] for a,b in zip(*results)]
    rng=random.Random(73);boot=sorted(sum(rng.choice(paired) for _ in paired)/len(paired) for _ in range(2000))
    output={'rule':'Una etiqueta answer; normalizar × ÷ − y paréntesis de ancho completo; evaluar solo el primer miembro antes de = con números exactos.',
            'interpretation':'Es una auditoría alternativa del primer miembro; no valida el resto de la cadena ni cambia la recompensa estricta.',
            'audit_code_sha256':digest(__file__),'verifier_sha256':digest(countdown.__file__),
            'base_protocol_sha256':digest(folders[0]/'protocol.json'),'trained_protocol_sha256':digest(folders[1]/'protocol.json'),
            'count':count,'samples_per_problem':n,
            'base':{key:sum(row[key] for row in results[0])/count for key in results[0][0]},
            'trained':{key:sum(row[key] for row in results[1])/count for key in results[1][0]},
            'paired_difference_alternate':sum(paired)/count,'bootstrap_95':[boot[49],boot[1949]]}
    Path(args.output).write_text(json.dumps(output,indent=2,ensure_ascii=False),encoding='utf8')
    print(json.dumps(output,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
