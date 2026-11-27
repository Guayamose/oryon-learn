"""Genera demostraciones para dos metas visibles y distintas instrucciones."""
import argparse
import json
from pathlib import Path
from language_tasks import LanguageTask
from p13_collector import grabar, EscritorLeRobot

p = argparse.ArgumentParser()
p.add_argument('--goal', choices=['azul', 'naranja'], required=True)
p.add_argument('--out', required=True)
p.add_argument('--count', type=int, default=100)
p.add_argument('--seed', type=int, default=50000)
args = p.parse_args()
task = LanguageTask(args.goal)
writer = EscritorLeRobot(args.out, task)
seed = args.seed; attempts = []
while len(writer.episodios) < args.count:
    task.reiniciar(seed)
    ep = grabar(task, seed, task.expert(seed), 'programado')
    attempts.append({'seed':seed, 'success':bool(ep['meta']['exito'])})
    if ep['meta']['exito']:
        writer.anadir(ep)
        print(f'{args.goal}: {len(writer.episodios)}/{args.count}, semilla {seed}', flush=True)
    seed += 1
writer.cerrar(n_entrenamiento=int(args.count * .8))
Path(args.out, 'meta', 'intentos.json').write_text(json.dumps(attempts, indent=2), encoding='utf-8')
print('Terminado', len(attempts), 'intentos', flush=True)
