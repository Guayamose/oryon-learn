"""Amplía Push-T con demostraciones programadas y semillas independientes."""
import argparse
import json
from pathlib import Path
from p13_pusht import TareaEmpujeT, ExpertoEmpujeT
from p13_collector import grabar, EscritorLeRobot

p = argparse.ArgumentParser()
p.add_argument('--out', required=True)
p.add_argument('--count', type=int, default=120)
p.add_argument('--seed', type=int, default=30000)
args = p.parse_args()
task = TareaEmpujeT()
writer = EscritorLeRobot(args.out, task)
seed = args.seed
attempts = []
while len(writer.episodios) < args.count:
    task.reiniciar(seed)
    expert = ExpertoEmpujeT(task.env, semilla=seed)
    ep = grabar(task, seed, lambda tarea, t: expert() * 1000, 'programado')
    attempts.append({'seed': seed, 'success': bool(ep['meta']['exito'])})
    if ep['meta']['exito']:
        writer.anadir(ep)
        print(f"{len(writer.episodios)}/{args.count}, semilla {seed}, intentos {len(attempts)}", flush=True)
    seed += 1
info = writer.cerrar(n_entrenamiento=args.count)
Path(args.out, 'meta', 'intentos.json').write_text(json.dumps(attempts, indent=2), encoding='utf-8')
print('Terminado', info['total_episodes'], 'episodios, intentos', len(attempts), flush=True)
