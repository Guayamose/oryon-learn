"""Despliega ACT LeRobot conservando cada episodio en una parte atómica.

Usa la misma construcción, observación, actuación y salida final JSON que
lerobot_act_experiment.py. Las partes permiten reanudar sin reescribir las
trayectorias completas tras cada episodio.
"""
import argparse
import hashlib
import json
import time
from pathlib import Path

import numpy as np
import torch

from episode_store import EpisodeStore
from lerobot_act_experiment import build
from p13_pusht import wilson


def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=['eval'])
    parser.add_argument('--task', choices=['transferencia', 'insercion'], required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    parser.add_argument('--episodes', type=int, default=100)
    parser.add_argument('--eval-seed', type=int, default=20000)
    parser.add_argument('--max-steps', type=int, help='Solo para diagnóstico; por defecto se ejecutan 400 pasos')
    parser.add_argument('--ensemble', action='store_true')
    args = parser.parse_args()
    if args.episodes < 1 or args.eval_seed < 0 or (args.max_steps is not None and args.max_steps < 1):
        parser.error('Conteos inválidos')
    checkpoint = Path(args.out)
    ck = torch.load(checkpoint, map_location='cpu', weights_only=False)
    if ck['task'] != args.task:
        raise ValueError('Tarea incorrecta')
    model, key = build(args.task, ck['chunk'], args.ensemble, ck['stats'])
    model.load_state_dict(ck['state_dict'])
    device = torch.device(args.device)
    model.to(device).eval()
    from p13_aloha import TareaAloha
    task = TareaAloha(args.task)
    result_path = Path(args.out + ('.ensemble.json' if args.ensemble else '.open.json'))
    pause_path = Path(args.out + '.pause')
    if Path(str(result_path) + '.partial').exists():
        raise ValueError('Hay un parcial del evaluador anterior; consérvalo y reanuda con esa ruta')
    contract = {'checkpoint_sha256': sha(checkpoint), 'task': args.task, 'ensemble': args.ensemble,
                'eval_seed': args.eval_seed, 'episodes': args.episodes, 'lerobot': '0.3.3',
                'device_type': device.type, 'torch': torch.__version__, 'max_steps': args.max_steps}
    here = Path(__file__).resolve().parent
    provenance = {'evaluator_sha256': sha(__file__), 'store_sha256': sha(here / 'episode_store.py'),
                  'policy_adapter_sha256': sha(here / 'lerobot_act_experiment.py')}
    store = EpisodeStore(result_path, contract, state_dim=len(task.estado()), provenance=provenance)
    if result_path.exists():
        raise ValueError('El resultado final ya existe; reutilízalo mediante el orquestador')
    try:
        for index in range(store.completed, args.episodes):
            seed = args.eval_seed + index
            task.reiniciar(seed)
            model.reset()
            success, trace, times = False, [], []
            horizon = min(task.pasos_max, args.max_steps) if args.max_steps is not None else task.pasos_max
            for t in range(horizon):
                obs = task.observar(True)
                batch = {key: torch.as_tensor(obs[key].transpose(2, 0, 1).copy(), device=device, dtype=torch.float32)[None] / 255,
                         'observation.state': torch.as_tensor(obs['observation.state'], device=device, dtype=torch.float32)[None]}
                if device.type == 'cuda':
                    torch.cuda.synchronize()
                start = time.perf_counter()
                action = model.select_action(batch)[0]
                if device.type == 'cuda':
                    torch.cuda.synchronize()
                times.append(time.perf_counter() - start)
                action = action.cpu().numpy()
                if not np.isfinite(action).all():
                    raise ValueError('Acción no finita')
                applied, reward, ok, done = task.actuar(action)
                success |= bool(ok)
                trace.append({'action': np.asarray(applied).tolist(), 'state': np.asarray(task.estado()).tolist(),
                              'reward': float(reward)})
                if done:
                    break
            record = {'seed': seed, 'success': success, 'steps': t + 1, 'reward': float(reward), 'trace': trace}
            store.add(record, times)
            print({k: v for k, v in record.items() if k != 'trace'}, flush=True)
            if pause_path.exists():
                pause_path.unlink()
                print('Pausa tras episodio', seed, flush=True)
                return
        store.assemble(wilson)
        print('Resultado final', result_path, flush=True)
    finally:
        if getattr(task.env, 'renderer', None):
            task.env.renderer.close()


if __name__ == '__main__':
    main()
