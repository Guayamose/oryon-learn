"""Entrenamiento y despliegue reproducibles con los adaptadores de p13-l01.

Uso: python act_experiment.py train --data RUTA --task transferencia --out salida.pt
     python act_experiment.py eval --task transferencia --out salida.pt
Coloca act_model.py, p13_pusht.py y p13_aloha.py en el mismo directorio.
"""
import argparse
import hashlib
import json
import random
import signal
import time
from pathlib import Path
import numpy as np
import torch
from act_model import ACT, act_loss, temporal_ensemble


def adapter(task):
    if task == 'empuje_t':
        from p13_pusht import TareaEmpujeT
        return TareaEmpujeT()
    from p13_aloha import TareaAloha
    return TareaAloha(task)


def training(args):
    from window_data import load_episodes, image_at
    from training_resume import dataset_fingerprints, save_resume, restore_resume
    train = []
    image_key = 'observation.image' if args.task == 'empuje_t' else 'observation.images.top'
    for path in args.data:
        info, episodes = load_episodes(Path(path), image_key)
        start, end = map(int, info['splits']['train'].split(':'))
        train.extend(episodes[start:end])
    pool_limit=getattr(args,'pool_limit',None)
    if pool_limit is not None:
        if not 1 <= pool_limit <= len(train): raise ValueError('Límite de reserva inválido')
        train=train[:pool_limit]
    if args.subset_seed is not None:
        order = np.random.default_rng(args.subset_seed).permutation(len(train))
        train = [train[i] for i in order]
    if args.train_episodes is not None:
        if not 1 <= args.train_episodes <= len(train):
            raise ValueError('Número de episodios de entrenamiento inválido')
        train = train[:args.train_episodes]
    if not train:
        raise ValueError('No hay episodios de entrenamiento')
    state_all = np.concatenate([e['observation.state'] for e in train]).astype('float32')
    action_all = np.concatenate([e['action'] for e in train]).astype('float32')
    mean_s, std_s = state_all.mean(0), state_all.std(0)
    mean_a, std_a = action_all.mean(0), action_all.std(0)
    std_s = np.where(std_s < 1e-6, 1, std_s)
    std_a = np.where(std_a < 1e-6, 1, std_a)
    rng = np.random.default_rng(args.seed)
    random.seed(args.seed)
    torch.manual_seed(args.seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(args.seed)
    device = torch.device(args.device)
    if device.type == 'cuda': torch.cuda.reset_peak_memory_stats(device)
    started = time.perf_counter()
    model = ACT(len(mean_s), len(mean_a), args.chunk, args.hidden, args.latent, layers=args.layers).to(device)
    optim = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-4)
    contract = {'task':args.task, 'datasets':dataset_fingerprints(args.data), 'train_episodes':args.train_episodes,
                'subset_seed':args.subset_seed, 'pool_limit':pool_limit, 'chunk':args.chunk, 'hidden':args.hidden, 'latent':args.latent,
                'layers':args.layers, 'batch':args.batch, 'lr':args.lr, 'beta':args.beta, 'seed':args.seed,
                'target_steps':args.steps, 'torch':torch.__version__, 'device_type':device.type}
    resume_path = str(args.out) + '.resume.pt'
    pause_path = Path(str(args.out) + '.pause')
    completed = restore_resume(resume_path, contract=contract, model=model, optimizer=optim, rng=rng, device=device) if args.resume else 0
    stopping = False
    def request_stop(signum, frame):
        nonlocal stopping
        stopping = True
    signal.signal(signal.SIGINT, request_stop)
    model.train()
    for step in range(completed, args.steps):
        imgs, states, actions, masks = [], [], [], []
        for _ in range(args.batch):
            ep = train[int(rng.integers(len(train)))]
            t = int(rng.integers(len(ep['action'])))
            n = min(args.chunk, len(ep['action']) - t)
            imgs.append(image_at(ep, image_key, t).transpose(2, 0, 1).astype('float32') / 255)
            states.append(((ep['observation.state'][t] - mean_s) / std_s).astype('float32'))
            a = np.zeros((args.chunk, len(mean_a)), dtype='float32')
            a[:n] = (ep['action'][t:t+n] - mean_a) / std_a
            actions.append(a)
            masks.append(np.arange(args.chunk) >= n)
        im, st, ac, mask = [torch.as_tensor(np.asarray(x), device=device) for x in (imgs, states, actions, masks)]
        pred, mu, logvar = model(im, st, ac, mask)
        loss, rec, kl = act_loss(pred, ac, mask, mu, logvar, args.beta)
        optim.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optim.step()
        if step == completed and device.type == 'cuda':
            torch.cuda.synchronize(device)
            print('Primera actualización de esta ejecución:',
                  {'elapsed_seconds':round(time.perf_counter()-started,3),
                   'cuda_peak_allocated_bytes':int(torch.cuda.max_memory_allocated(device)),
                   'cuda_peak_reserved_bytes':int(torch.cuda.max_memory_reserved(device))},flush=True)
        if step == 0 or (step + 1) % 100 == 0:
            print(f'{step+1}: L1={rec.item():.5f} KL={kl.item():.5f}', flush=True)
        pause_requested = stopping or pause_path.exists()
        if (step + 1) % args.save_every == 0 or pause_requested:
            save_resume(resume_path, completed=step+1, contract=contract, model=model, optimizer=optim, rng=rng, device=device)
            print('Punto reanudable', step+1, resume_path, flush=True)
        if pause_requested:
            pause_path.unlink(missing_ok=True)
            print('Pausa después de una actualización completa', flush=True)
            return
    checkpoint = {'weights': model.state_dict(), 'task': args.task, 'chunk': args.chunk,
                  'hidden': args.hidden, 'latent': args.latent, 'layers': args.layers,
                  'mean_s': mean_s, 'std_s': std_s, 'mean_a': mean_a, 'std_a': std_a,
                  'steps': args.steps, 'seed': args.seed, 'train_episodes': len(train),
                  'beta': args.beta, 'torch': torch.__version__, 'contract':contract}
    final_checkpoint=Path(args.out); checkpoint_temp=Path(str(final_checkpoint)+'.tmp')
    torch.save(checkpoint, checkpoint_temp); checkpoint_temp.replace(final_checkpoint)
    with open(args.out,'rb') as f: checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
    manifest=Path(str(args.out)+'.manifest.json'); manifest_temp=Path(str(manifest)+'.tmp')
    manifest_temp.write_text(json.dumps({'contract':contract,'sha256':checkpoint_hash},indent=2),encoding='utf-8')
    manifest_temp.replace(manifest)
    print('Guardado', args.out, flush=True)


def evaluate(args):
    device = torch.device(args.device)
    if device.type == 'cuda': torch.cuda.reset_peak_memory_stats(device)
    ck = torch.load(args.out, map_location=device, weights_only=False)
    if ck['task'] != args.task:
        raise ValueError('La tarea no coincide con el checkpoint')
    model = ACT(len(ck['mean_s']), len(ck['mean_a']), ck['chunk'], ck['hidden'], ck['latent'], layers=ck['layers']).to(device)
    model.load_state_dict(ck['weights']); model.eval()
    if args.condition != 'id':
        if args.task != 'empuje_t': raise ValueError('OODTask solo admite empuje_t')
        from ood_task import OODTask
        task = OODTask(args.condition)
    else:
        task = adapter(args.task)
    result_path = Path(str(args.out) + '.' + args.condition + ('.ensemble' if args.ensemble else '.open') + '.json')
    partial_path = Path(str(result_path) + '.partial')
    pause_path = Path(str(args.out) + '.pause')
    with open(args.out,'rb') as f:
        checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
    contract={'checkpoint_sha256':checkpoint_hash, 'task':args.task, 'condition':args.condition,
              'ensemble':args.ensemble, 'm':args.m, 'eval_seed':args.eval_seed, 'episodes':args.episodes,
              'device_type':device.type, 'torch':torch.__version__}
    times, records = [], []
    if partial_path.exists():
        partial=json.loads(partial_path.read_text(encoding='utf-8'))
        if partial['contract'] != contract: raise ValueError('Contrato de evaluación parcial distinto')
        times,records=partial['times'],partial['records']
        if [r['seed'] for r in records] != list(range(args.eval_seed,args.eval_seed+len(records))):
            raise ValueError('Semillas de evaluación parcial incompatibles')
    for seed in range(args.eval_seed + len(records), args.eval_seed + args.episodes):
        task.reiniciar(seed); chunks = []; success = False; trace = []
        for t in range(task.pasos_max):
            if args.ensemble or t % ck['chunk'] == 0:
                obs = task.observar(True)
                image = torch.as_tensor(obs[task.clave_imagen].transpose(2, 0, 1).copy(), dtype=torch.float32, device=device)[None] / 255
                state = torch.as_tensor((obs['observation.state'] - ck['mean_s']) / ck['std_s'], dtype=torch.float32, device=device)[None]
                if device.type == 'cuda': torch.cuda.synchronize()
                before = time.perf_counter()
                with torch.no_grad(): pred = model(image, state)[0][0]
                if device.type == 'cuda': torch.cuda.synchronize()
                times.append(time.perf_counter() - before)
                chunks.append((t, pred))
            chunks = [(s, a) for s, a in chunks if t < s + len(a)]
            a = temporal_ensemble(chunks, t, args.m) if args.ensemble else chunks[-1][1][t-chunks[-1][0]]
            action = a.cpu().numpy() * ck['std_a'] + ck['mean_a']
            _, reward, ok, done = task.actuar(action)
            success |= bool(ok)
            if args.task == 'empuje_t':
                from p13_pusht import cobertura
                pose = task.env.pose()
                trace.append({'agent': (task.env.agente() * 1000).tolist(),
                              'object': (pose[:2] * 1000).tolist(), 'angle': float(pose[2]),
                              'coverage': float(cobertura(pose))})
            else:
                trace.append({'state':task.observar(False)['observation.state'].tolist(), 'reward':float(reward)})
            if done: break
        record = {'seed': seed, 'success': success, 'steps': t+1, 'final_reward': float(reward), 'trace': trace}
        if args.condition == 'push':
            record['perturbation'] = {'step': task.kick_at, 'velocity_delta_m_s': task.push_speed * task.kick_direction,
                                      'applied': task.kick_at < t + 1}
        records.append(record)
        print({k: v for k, v in records[-1].items() if k != 'trace'}, flush=True)
        temp=Path(str(partial_path)+'.tmp')
        temp.write_text(json.dumps({'contract':contract,'times':times,'records':records}),encoding='utf-8')
        temp.replace(partial_path)
        if pause_path.exists():
            pause_path.unlink(); print('Pausa tras episodio',seed,flush=True); return
    from p13_pusht import wilson
    count = sum(r['success'] for r in records)
    lo, hi = wilson(count, len(records))
    result = {'contract':contract, 'task': args.task, 'condition': args.condition, 'ensemble': args.ensemble, 'm': args.m,
              'successes': count, 'episodes': len(records), 'wilson95': [max(0., lo), min(1., hi)],
              'model_latency_ms_median': float(np.median(times) * 1000),
              'cuda_peak_allocated_bytes_this_run': int(torch.cuda.max_memory_allocated(device)) if device.type == 'cuda' else None,
              'cuda_peak_reserved_bytes_this_run': int(torch.cuda.max_memory_reserved(device)) if device.type == 'cuda' else None,
              'records': records}
    final_temp=Path(str(result_path)+'.tmp')
    final_temp.write_text(json.dumps(result, indent=2), encoding='utf-8')
    final_temp.replace(result_path)
    partial_path.unlink(missing_ok=True)
    print(json.dumps({k: v for k, v in result.items() if k != 'records'}, indent=2), flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('mode', choices=['train', 'eval'])
    p.add_argument('--task', choices=['empuje_t', 'transferencia', 'insercion'], required=True)
    p.add_argument('--data', nargs='+'); p.add_argument('--out', required=True)
    p.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--chunk', type=int, default=100); p.add_argument('--hidden', type=int, default=128)
    p.add_argument('--latent', type=int, default=16); p.add_argument('--layers', type=int, default=2)
    p.add_argument('--steps', type=int, default=10000); p.add_argument('--batch', type=int, default=8)
    p.add_argument('--train-episodes', type=int); p.add_argument('--subset-seed', type=int); p.add_argument('--pool-limit',type=int)
    p.add_argument('--resume', action='store_true'); p.add_argument('--save-every', type=int, default=1000)
    p.add_argument('--lr', type=float, default=1e-4); p.add_argument('--beta', type=float, default=0.1)
    p.add_argument('--seed', type=int, default=0); p.add_argument('--episodes', type=int, default=100)
    p.add_argument('--eval-seed', type=int, default=20000); p.add_argument('--ensemble', action='store_true')
    p.add_argument('--m', type=float, default=0.01)
    p.add_argument('--condition', choices=['id', 'position', 'light', 'object', 'push'], default='id')
    args = p.parse_args()
    if args.save_every < 1 or args.steps < 1 or args.episodes < 1: p.error('Los conteos deben ser positivos')
    if args.mode == 'train' and not args.data: p.error('train necesita --data')
    if args.mode == 'train': training(args)
    else: evaluate(args)
