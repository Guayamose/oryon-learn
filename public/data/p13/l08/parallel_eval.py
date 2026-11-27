"""Evalúa checkpoints completos en procesos independientes, con trabajo reanudable.

Cada proceso tiene su propio entorno y su archivo de salida; `--workers`
determina cuántos se ejecutan simultáneamente. No inicia entrenamientos.
"""
import argparse
import concurrent.futures
import hashlib
from importlib.metadata import version
import json
import os
import subprocess
import sys
from pathlib import Path


def sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def complete(path, checkpoint_sha, family, condition, episodes, eval_seed, device):
    if not path.exists():
        return False
    data = json.loads(path.read_text(encoding='utf-8'))
    contract, records = data['contract'], data['records']
    expected = {'checkpoint_sha256': checkpoint_sha, 'condition': condition, 'episodes': episodes,
                'eval_seed': eval_seed, 'device_type': device, 'torch': version('torch')}
    if any(contract.get(k) != v for k, v in expected.items()):
        raise ValueError(f'Contrato incompatible: {path}')
    if family == 'act' and (contract.get('task') != 'empuje_t' or contract.get('ensemble') is not False):
        raise ValueError(f'Se esperaba ACT Push-T en bucle abierto: {path}')
    if family == 'diffusion' and (contract.get('execute') != 8 or contract.get('ddim_steps') != 10):
        raise ValueError(f'Horizontes de difusión distintos: {path}')
    if ([r['seed'] for r in records] != list(range(eval_seed, eval_seed + episodes)) or
            any(type(r['success']) is not bool for r in records) or
            data['successes'] != sum(r['success'] for r in records)):
        raise ValueError(f'Episodios o conteo incompatibles: {path}')
    return True


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--act-dir', type=Path)
    parser.add_argument('--diffusion-dir', type=Path)
    parser.add_argument('--act-script', type=Path)
    parser.add_argument('--diffusion-script', type=Path)
    parser.add_argument('--families', nargs='+', choices=['act', 'diffusion'], required=True)
    parser.add_argument('--sizes', nargs='+', type=int, default=[10, 25, 50, 100, 200])
    parser.add_argument('--seeds', nargs='+', type=int, default=[0, 1])
    parser.add_argument('--conditions', nargs='+', choices=['id', 'position', 'light', 'object', 'push'],
                        default=['id', 'position', 'light', 'object', 'push'])
    parser.add_argument('--episodes', type=int, default=100)
    parser.add_argument('--eval-seed', type=int, default=20000)
    parser.add_argument('--train-steps', type=int, default=2000)
    parser.add_argument('--subset-seed', type=int, default=2026)
    parser.add_argument('--device', choices=['cpu', 'cuda'], default='cpu')
    parser.add_argument('--workers', type=int, default=1)
    parser.add_argument('--wrapper', type=Path, help='Envoltorio opcional que recibe el evaluador')
    args = parser.parse_args()
    if args.workers < 1 or args.episodes < 1 or args.train_steps < 1 or args.eval_seed < 0:
        parser.error('Trabajadores y episodios deben ser positivos; la semilla no puede ser negativa')
    if any(len(items) != len(set(items)) for items in (args.families, args.sizes, args.seeds, args.conditions)):
        parser.error('Cada familia, tamaño, semilla y condición debe aparecer una vez')
    jobs = []
    for family in args.families:
        root = args.act_dir if family == 'act' else args.diffusion_dir
        script = args.act_script if family == 'act' else args.diffusion_script
        if root is None or script is None:
            parser.error(f'Faltan directorio o evaluador de {family}')
        root, script = root.resolve(), script.resolve()
        for n in args.sizes:
            for seed in args.seeds:
                checkpoint = root / f'{family}-n{n}-s{seed}.pt'
                digest = sha(checkpoint)
                manifest = json.loads(Path(str(checkpoint) + '.manifest.json').read_text(encoding='utf-8'))
                expected_training = {'train_episodes': n, 'seed': seed, 'target_steps': args.train_steps,
                                     'subset_seed': args.subset_seed}
                if manifest['sha256'] != digest or any(manifest['contract'].get(k) != v for k, v in expected_training.items()):
                    raise ValueError(f'Checkpoint o entrenamiento incompatible: {checkpoint}')
                for condition in args.conditions:
                    suffix = '.open.json' if family == 'act' else '.eval.json'
                    result = Path(str(checkpoint) + f'.{condition}' + suffix)
                    if complete(result, digest, family, condition, args.episodes, args.eval_seed, args.device):
                        print('Reutilizado', result.name, flush=True)
                    else:
                        jobs.append((family, script, checkpoint, result, digest, condition))

    def run(job):
        family, script, checkpoint, result, digest, condition = job
        prefix = [sys.executable, '-u', str(args.wrapper.resolve()), str(script)] if args.wrapper else [sys.executable, '-u', str(script)]
        command = prefix + ['eval', '--out', str(checkpoint),
                   '--episodes', str(args.episodes), '--eval-seed', str(args.eval_seed),
                   '--condition', condition, '--device', args.device]
        if family == 'act':
            command.extend(['--task', 'empuje_t'])
        log_path = Path(str(result) + '.parallel.log')
        with log_path.open('a', encoding='utf-8') as log:
            subprocess.run(command, stdout=log, stderr=subprocess.STDOUT, env=os.environ, check=True)
        if not complete(result, digest, family, condition, args.episodes, args.eval_seed, args.device):
            raise RuntimeError(f'Pausa o salida sin resultado completo: {result}; conserva el parcial')
        return result.name

    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as executor:
        for name in executor.map(run, jobs):
            print('Completado', name, flush=True)


if __name__ == '__main__':
    main()
