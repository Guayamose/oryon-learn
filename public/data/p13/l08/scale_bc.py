"""Barrido BC con subconjuntos anidados de episodios de p13-l01."""
import argparse
import hashlib
import json
import signal
import sys
from pathlib import Path
import numpy as np
import torch
from p13_pusht import leer_lerobot, wilson
from p13_bc import matriz, normalizador, Politica, evaluar
from training_resume import dataset_fingerprints, save_resume, restore_resume

p = argparse.ArgumentParser()
p.add_argument('--data', nargs='+', required=True)
p.add_argument('--out', required=True)
p.add_argument('--sizes', type=int, nargs='+', default=[10, 25, 50, 100, 200])
p.add_argument('--seeds', type=int, nargs='+', default=[0, 1, 2])
p.add_argument('--subset-seed', type=int, default=2026); p.add_argument('--pool-limit',type=int)
p.add_argument('--steps', type=int, default=2000)
p.add_argument('--episodes', type=int, default=100)
p.add_argument('--eval-seed', type=int, default=20000)
p.add_argument('--device', default='cuda' if torch.cuda.is_available() else 'cpu')
p.add_argument('--resume', action='store_true'); p.add_argument('--save-every', type=int, default=500)
args = p.parse_args()
if args.save_every < 1 or args.steps < 1 or args.episodes < 1: p.error('Los conteos deben ser positivos')
out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
pool = []; labels = []
for path in args.data:
    info, _, episodes, _ = leer_lerobot(path)
    start, end = map(int, info['splits']['train'].split(':'))
    pool.extend(episodes[start:end]); labels.extend([(str(path), i) for i in range(start, end)])
if args.pool_limit is not None:
    if not 1 <= args.pool_limit <= len(pool): raise ValueError('Límite de reserva inválido')
    pool=pool[:args.pool_limit]; labels=labels[:args.pool_limit]
if not args.sizes or min(args.sizes) < 1 or max(args.sizes) > len(pool):
    raise ValueError('Tamaños fuera del conjunto de entrenamiento')
order = np.random.default_rng(args.subset_seed).permutation(len(pool))
subset_file = out / 'subsets.json'
subset = {'subset_seed':args.subset_seed, 'order':[list(labels[i]) for i in order], 'sizes':args.sizes}
if subset_file.exists():
    prior = json.loads(subset_file.read_text(encoding='utf-8'))
    def canonical(items):
        return [(str(Path(path).resolve()), int(index)) for path,index in items]
    if prior['subset_seed'] != subset['subset_seed'] or canonical(prior['order']) != canonical(subset['order']):
        raise ValueError('El manifiesto existente selecciona otros episodios')
else:
    temp = Path(str(subset_file)+'.tmp')
    temp.write_text(json.dumps(subset,indent=2),encoding='utf-8'); temp.replace(subset_file)
device = torch.device(args.device)
fingerprints = dataset_fingerprints(args.data)
stopping = False
def request_stop(signum, frame):
    global stopping
    stopping = True
signal.signal(signal.SIGINT, request_stop)
for n in args.sizes:
    selected = [pool[i] for i in order[:n]]
    x = np.concatenate([matriz(e) for e in selected])
    y = np.concatenate([e['action'] for e in selected]).astype('float32')
    xm, xs = normalizador(x); am, ast = normalizador(y)
    stats = tuple(np.asarray(z, dtype='float32') for z in (xm, xs, am, ast))
    tx = torch.as_tensor((x - xm) / xs, device=device)
    ty = torch.as_tensor((y - am) / ast, device=device)
    for seed in args.seeds:
        torch.manual_seed(seed); rng = np.random.default_rng(seed)
        net = Politica().to(device); optimizer = torch.optim.Adam(net.parameters(), lr=3e-4)
        target = out / f'bc-n{n}-s{seed}.pt'
        result_path = out / f'bc-n{n}-s{seed}.json'
        resume_path = Path(str(target) + '.resume.pt')
        pause_path = out / 'pause'
        contract = {'datasets':fingerprints, 'n':n, 'seed':seed, 'subset_seed':args.subset_seed,
                    'steps':args.steps, 'pool_limit':args.pool_limit, 'batch':512, 'lr':3e-4, 'torch':torch.__version__, 'device_type':device.type}
        if target.exists():
            ck = torch.load(target, map_location=device, weights_only=False)
            if ck['n'] != n or ck['seed'] != seed or ck['steps'] != args.steps or ck['subset_seed'] != args.subset_seed:
                raise ValueError('Checkpoint existente con contrato distinto')
            if any(not np.allclose(a,b) for a,b in zip(stats,ck['stats'])): raise ValueError('Estadísticas distintas')
            net.load_state_dict(ck['state_dict'])
        else:
            completed=restore_resume(resume_path,contract=contract,model=net,optimizer=optimizer,rng=rng,device=device) if args.resume and resume_path.exists() else 0
            for step in range(completed,args.steps):
                idx = torch.as_tensor(rng.integers(len(tx), size=512), device=device)
                loss = (net(tx[idx]) - ty[idx]).square().mean()
                optimizer.zero_grad(set_to_none=True); loss.backward(); optimizer.step()
                pause_requested = stopping or pause_path.exists()
                if (step+1)%args.save_every==0 or pause_requested:
                    save_resume(resume_path,completed=step+1,contract=contract,model=net,optimizer=optimizer,rng=rng,device=device)
                    print('Punto reanudable',n,seed,step+1,flush=True)
                if pause_requested:
                    pause_path.unlink(missing_ok=True)
                    sys.exit(0)
            checkpoint_temp=Path(str(target)+'.tmp')
            torch.save({'state_dict':net.state_dict(), 'stats':stats, 'seed':seed, 'n':n,
                        'steps':args.steps, 'subset_seed':args.subset_seed, 'contract':contract}, checkpoint_temp)
            checkpoint_temp.replace(target)
        if result_path.exists():
            old = json.loads(result_path.read_text(encoding='utf-8'))
            if [r['seed'] for r in old['episodes']] != list(range(args.eval_seed,args.eval_seed+args.episodes)):
                raise ValueError('El resultado existente usa otras semillas de evaluación')
            print('Resultado ya presente',result_path,flush=True)
            continue
        if stopping or pause_path.exists():
            pause_path.unlink(missing_ok=True)
            sys.exit(0)
        partial_path = out / f'bc-n{n}-s{seed}.partial.json'
        records = json.loads(partial_path.read_text(encoding='utf-8')) if partial_path.exists() else []
        expected = list(range(args.eval_seed,args.eval_seed+args.episodes))
        if [r['seed'] for r in records] != expected[:len(records)]:
            raise ValueError('Resultado parcial con semillas incompatibles')
        for start in range(len(records),len(expected),32):
            batch = evaluar(net, stats, expected[start:start+32], x, device)
            records.extend(batch['episodes'])
            temp = partial_path.with_suffix('.tmp')
            temp.write_text(json.dumps(records, indent=2), encoding='utf-8')
            temp.replace(partial_path)
            if stopping or pause_path.exists():
                pause_path.unlink(missing_ok=True)
                print('Pausa tras evaluar',len(records),'episodios',flush=True)
                sys.exit(0)
        k = sum(bool(r['success']) for r in records)
        lo, hi = wilson(k,len(records))
        with target.open('rb') as f: checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
        result = {'successes':k,'n':len(records),'wilson':[max(0.,lo),min(1.,hi)],'episodes':records,
                  'evaluation_device_type':device.type, 'checkpoint_sha256':checkpoint_hash}
        final_temp=Path(str(result_path)+'.tmp')
        final_temp.write_text(json.dumps(result, indent=2), encoding='utf-8'); final_temp.replace(result_path)
        partial_path.unlink(missing_ok=True)
        print(f'n={n} seed={seed} éxito={result["successes"]}/{result["n"]}', flush=True)
