"""Comparación didáctica determinista de acciones en sesiones WSL aisladas.

Veinte tareas: calcular (a+b)*c. Un planificador fijo produce Python compuesto
en una acción o JSON estricto con dos herramientas aritméticas. No se usa LLM;
no mide inteligencia ni ofrece comparación justa de latencia entre sistemas.
"""
import argparse
import hashlib
import json
import random
import subprocess
import time
from pathlib import Path
from session_bridge import WSLSession


def tasks(n=20, seed=1423):
    rng = random.Random(seed)
    return [{'id': i, 'a': rng.randint(10, 999), 'b': rng.randint(10, 999),
             'c': rng.randint(2, 19)} for i in range(n)]


def read_number(result):
    if result.get('status') != 'ok' or result.get('truncated'):
        raise RuntimeError('la sesión no produjo un resultado íntegro: '+str(result))
    return int(result['output'].strip())


def dispatch(session, action):
    payload = json.loads(action)
    if not isinstance(payload, dict) or set(payload) != {'op', 'x', 'y'}:
        raise ValueError('esquema JSON inválido')
    if payload['op'] not in ('sumar','multiplicar') or any(type(payload[k]) is not int for k in ('x','y')):
        raise ValueError('operación o argumentos inválidos')
    operator = '+' if payload['op'] == 'sumar' else '*'
    # Operandos validados como enteros; no se interpola código arbitrario del JSON.
    return read_number(session.execute(f"print({payload['x']} {operator} {payload['y']})"))


def run_one(row, method, cli):
    a,b,c = row['a'],row['b'],row['c']
    start=time.monotonic()
    with WSLSession(cli) as session:
        if method == 'python':
            actions=[f'total = {a} + {b}\nprint(total * {c})']
            answer=read_number(session.execute(actions[0]))
        elif method == 'json':
            actions=[json.dumps({'op':'sumar','x':a,'y':b})]
            intermediate=dispatch(session,actions[0])
            actions.append(json.dumps({'op':'multiplicar','x':intermediate,'y':c}))
            answer=dispatch(session,actions[1])
        else:raise ValueError('método desconocido')
    return {**row,'method':method,'actions':actions,'answer':answer,'expected':(a+b)*c,
            'correct':answer==(a+b)*c,'action_count':len(actions),'wall_seconds':time.monotonic()-start}


def main():
    ap=argparse.ArgumentParser();ap.add_argument('--output',required=True)
    args=ap.parse_args();out=Path(args.output)
    if out.exists():raise FileExistsError(out)
    cli=subprocess.check_output(['wsl','-d','Ubuntu','--','wslpath','-a',str(Path(__file__).with_name('session_cli.py').resolve())],text=True).strip()
    rows=[]
    for row in tasks():
        for method in ('python','json'):
            record=run_one(row,method,cli);rows.append(record)
            print(record['id'],method,record['correct'],record['action_count'],flush=True)
    payload={'protocol':'scripted-20-v1','seed':1423,'planner':'reglas deterministas, sin modelo',
             'sandbox':'sesiones separadas en WSL para cada método y tarea',
             'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
             'rows':rows,'limitation':'No mide capacidad de un LLM ni compara latencias de manera justa.'}
    out.write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf8')


if __name__=='__main__':main()
