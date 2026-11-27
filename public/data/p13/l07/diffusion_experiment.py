"""Entrena y evalúa Diffusion Policy sobre el Push-T de p13-l01."""
import argparse
import hashlib
import json
import signal
import time
from pathlib import Path
import numpy as np
import torch
from diffusion_model import DiffusionPolicy, EMA, cosine_alphas, noise_loss, ddim
from p13_pusht import TareaEmpujeT, wilson, cobertura
from window_data import load_episodes, image_at
from training_resume import dataset_fingerprints, save_resume, restore_resume


def train(args):
    train = []
    for path in args.data:
        info, episodes = load_episodes(Path(path), 'observation.image')
        begin, end = map(int, info['splits']['train'].split(':'))
        train.extend(episodes[begin:end])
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
    states = np.concatenate([e['observation.state'] for e in train]).astype('float32')
    actions = np.concatenate([e['action'] for e in train]).astype('float32')
    mean, std = states.mean(0), states.std(0)
    std = np.where(std < 1e-6, 1, std)
    low, high = actions.min(0), actions.max(0)
    span = np.where(high - low < 1e-6, 1, high - low)
    torch.manual_seed(args.seed)
    if torch.cuda.is_available(): torch.cuda.manual_seed_all(args.seed)
    rng = np.random.default_rng(args.seed)
    device = torch.device(args.device)
    model = DiffusionPolicy().to(device)
    ema = EMA(model, args.ema)
    alphas = cosine_alphas(args.noise_steps).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.lr, weight_decay=1e-6)
    contract={'datasets':dataset_fingerprints(args.data), 'train_episodes':args.train_episodes,
              'subset_seed':args.subset_seed, 'pool_limit':pool_limit, 'horizon':args.horizon, 'noise_steps':args.noise_steps,
              'batch':args.batch, 'lr':args.lr, 'ema_decay':args.ema, 'seed':args.seed,
              'target_steps':args.steps, 'torch':torch.__version__, 'device_type':device.type}
    resume_path=str(args.out)+'.resume.pt'
    pause_path=Path(str(args.out)+'.pause')
    completed=restore_resume(resume_path,contract=contract,model=model,optimizer=optimizer,rng=rng,device=device,ema=ema) if args.resume else 0
    stopping=False
    def request_stop(signum, frame):
        nonlocal stopping
        stopping=True
    signal.signal(signal.SIGINT, request_stop)
    for step in range(completed,args.steps):
        imgs, st, act = [], [], []
        for _ in range(args.batch):
            ep = train[int(rng.integers(len(train)))]; t = int(rng.integers(len(ep['action'])))
            # Se prolonga la última acción cuando el horizonte cruza el final.
            indices = np.minimum(np.arange(t, t + args.horizon), len(ep['action']) - 1)
            imgs.append(image_at(ep, 'observation.image', t).transpose(2, 0, 1).astype('float32') / 255)
            st.append(((ep['observation.state'][t] - mean) / std).astype('float32'))
            act.append((2 * (ep['action'][indices] - low) / span - 1).astype('float32'))
        im, state, action = [torch.as_tensor(np.asarray(a), device=device) for a in (imgs, st, act)]
        loss = noise_loss(model, action, im, state, alphas)
        optimizer.zero_grad(set_to_none=True); loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); optimizer.step(); ema.update(model)
        if step == 0 or (step + 1) % 100 == 0: print(f'{step+1}: MSE ruido={loss.item():.5f}', flush=True)
        pause_requested=stopping or pause_path.exists()
        if (step+1)%args.save_every==0 or pause_requested:
            save_resume(resume_path,completed=step+1,contract=contract,model=model,optimizer=optimizer,rng=rng,device=device,ema=ema)
            print('Punto reanudable',step+1,resume_path,flush=True)
        if pause_requested:
            pause_path.unlink(missing_ok=True)
            print('Pausa después de una actualización completa',flush=True)
            return
    checkpoint_temp=Path(str(args.out)+'.tmp')
    torch.save({'weights': ema.model.state_dict(), 'mean': mean, 'std': std, 'low': low, 'span': span,
                'horizon': args.horizon, 'noise_steps': args.noise_steps, 'seed': args.seed,
                'steps': args.steps, 'train_episodes': len(train), 'ema': args.ema, 'contract':contract}, checkpoint_temp)
    checkpoint_temp.replace(args.out)
    with open(args.out,'rb') as f: checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
    manifest=Path(str(args.out)+'.manifest.json'); manifest_temp=Path(str(manifest)+'.tmp')
    manifest_temp.write_text(json.dumps({'contract':contract,'sha256':checkpoint_hash},indent=2),encoding='utf-8')
    manifest_temp.replace(manifest)
    print('Guardado', args.out, flush=True)


def evaluate(args):
    device = torch.device(args.device)
    ck = torch.load(args.out, map_location=device, weights_only=False)
    if not 1 <= args.execute <= ck['horizon']:
        raise ValueError('El horizonte de ejecución debe estar entre 1 y el de predicción')
    model = DiffusionPolicy().to(device); model.load_state_dict(ck['weights']); model.eval()
    alphas = cosine_alphas(ck['noise_steps']).to(device)
    if args.condition == 'id': task = TareaEmpujeT()
    else:
        from ood_task import OODTask
        task = OODTask(args.condition)
    result_path=Path(str(args.out)+'.'+args.condition+'.eval.json')
    partial_path=Path(str(result_path)+'.partial'); pause_path=Path(str(args.out)+'.pause')
    with open(args.out,'rb') as f: checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
    contract={'checkpoint_sha256':checkpoint_hash,'condition':args.condition,'eval_seed':args.eval_seed,
              'episodes':args.episodes,'execute':args.execute,'ddim_steps':args.ddim_steps,
              'device_type':device.type,'torch':str(torch.__version__)}
    records, times, cycles = [], [], []
    if partial_path.exists():
        partial=json.loads(partial_path.read_text(encoding='utf-8'))
        if partial['contract'] != contract: raise ValueError('Contrato de evaluación parcial distinto')
        records,times,cycles=partial['records'],partial['times'],partial['cycles']
        if [r['seed'] for r in records] != list(range(args.eval_seed,args.eval_seed+len(records))):
            raise ValueError('Semillas de evaluación parcial incompatibles')
    for seed in range(args.eval_seed+len(records), args.eval_seed + args.episodes):
        task.reiniciar(seed); success = False; pending = []; trace = []
        gen = torch.Generator(device=device).manual_seed(seed)
        for t in range(task.pasos_max):
            cycle_start=time.perf_counter()
            if not pending:
                obs = task.observar(True)
                im = torch.as_tensor(obs[task.clave_imagen].transpose(2, 0, 1).copy(), device=device, dtype=torch.float32)[None] / 255
                st = torch.as_tensor((obs['observation.state'] - ck['mean']) / ck['std'], device=device, dtype=torch.float32)[None]
                if device.type == 'cuda': torch.cuda.synchronize()
                before = time.perf_counter()
                pred = ddim(model, im, st, alphas, ck['horizon'], len(ck['low']), args.ddim_steps, gen)[0]
                if device.type == 'cuda': torch.cuda.synchronize()
                times.append(time.perf_counter() - before)
                pending = list(pred[:args.execute].cpu().numpy())
            action = (np.clip(pending.pop(0), -1, 1) + 1) * ck['span'] / 2 + ck['low']
            _, reward, ok, done = task.actuar(action); success |= bool(ok)
            cycles.append(time.perf_counter()-cycle_start)
            pose = task.env.pose()
            trace.append({'agent': (task.env.agente() * 1000).tolist(), 'object': (pose[:2] * 1000).tolist(),
                          'angle': float(pose[2]), 'coverage': float(cobertura(pose))})
            if done: break
        record = {'seed': seed, 'success': success, 'coverage': float(cobertura(task.env.pose())), 'steps': t + 1, 'trace': trace}
        if args.condition == 'push':
            record['perturbation'] = {'step': task.kick_at, 'velocity_delta_m_s': task.push_speed * task.kick_direction,
                                      'applied': task.kick_at < t + 1}
        records.append(record)
        print({k: v for k, v in records[-1].items() if k != 'trace'}, flush=True)
        temp=Path(str(partial_path)+'.tmp')
        temp.write_text(json.dumps({'contract':contract,'times':times,'cycles':cycles,'records':records}),encoding='utf-8')
        temp.replace(partial_path)
        if pause_path.exists():
            pause_path.unlink(); print('Pausa tras episodio',seed,flush=True); return
    count = sum(r['success'] for r in records)
    coverage = np.asarray([r['coverage'] for r in records])
    rng = np.random.default_rng(2026)
    bootstrap = rng.choice(coverage, size=(2000, len(coverage)), replace=True).mean(axis=1)
    lo, hi = wilson(count, len(records))
    result = {'contract':contract, 'condition': args.condition, 'successes': count, 'episodes': len(records), 'wilson95': [max(0., lo), min(1., hi)],
              'mean_final_coverage': float(coverage.mean()), 'coverage_bootstrap95': np.quantile(bootstrap, [.025, .975]).tolist(),
              'model_latency_ms_median': float(np.median(times) * 1000),
              'control_cycle_ms_p95': float(np.quantile(cycles,.95)*1000),
              'cycles_within_100ms': float(np.mean(np.asarray(cycles)<.1)), 'records': records}
    final_temp=Path(str(result_path)+'.tmp')
    final_temp.write_text(json.dumps(result, indent=2), encoding='utf-8')
    final_temp.replace(result_path)
    partial_path.unlink(missing_ok=True)
    print(json.dumps({k:v for k,v in result.items() if k != 'records'}, indent=2), flush=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('mode', choices=['train', 'eval'])
    p.add_argument('--data', nargs='+'); p.add_argument('--out', required=True)
    p.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--horizon', type=int, default=16); p.add_argument('--noise-steps', type=int, default=100)
    p.add_argument('--steps', type=int, default=10000); p.add_argument('--batch', type=int, default=64)
    p.add_argument('--train-episodes', type=int); p.add_argument('--subset-seed', type=int); p.add_argument('--pool-limit',type=int)
    p.add_argument('--resume',action='store_true'); p.add_argument('--save-every',type=int,default=1000)
    p.add_argument('--lr', type=float, default=1e-4); p.add_argument('--ema', type=float, default=.995)
    p.add_argument('--seed', type=int, default=0); p.add_argument('--episodes', type=int, default=100)
    p.add_argument('--eval-seed', type=int, default=20000); p.add_argument('--execute', type=int, default=8)
    p.add_argument('--ddim-steps', type=int, default=10)
    p.add_argument('--condition', choices=['id', 'position', 'light', 'object', 'push'], default='id')
    args = p.parse_args()
    if args.horizon % 2: p.error('El horizonte debe ser par')
    if args.mode == 'eval' and args.execute <= 0: p.error('La ejecución debe ser positiva')
    if args.save_every < 1 or args.steps < 1 or args.episodes < 1: p.error('Los conteos deben ser positivos')
    if args.mode == 'train' and not args.data: p.error('train necesita --data')
    if args.mode == 'train': train(args)
    else: evaluate(args)
