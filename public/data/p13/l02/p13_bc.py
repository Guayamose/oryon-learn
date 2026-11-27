"""Clonación sobre el contrato de p13-l01. Ejecutar junto a p13_pusht.py."""
from pathlib import Path
import json
import numpy as np
import torch
from scipy.spatial import cKDTree
from p13_pusht import TareaEmpujeT, leer_lerobot, wilson, cobertura


def matriz(ep):
    return np.concatenate([ep['observation.state'], ep['observation.environment_state']], axis=1).astype('float32')


def normalizador(x):
    mean = x.mean(axis=0)
    sd = x.std(axis=0)
    return mean, np.where(sd < 1e-6, 1, sd)


class Politica(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.net = torch.nn.Sequential(torch.nn.Linear(18, 256), torch.nn.ReLU(),
                                       torch.nn.Linear(256, 256), torch.nn.ReLU(), torch.nn.Linear(256, 2))
    def forward(self, x):
        return self.net(x)


def evaluar(model, stats, seeds, reference, device, batch_size=32):
    """Despliegues con simuladores independientes; se consulta la red por lote."""
    xm, xs, am, ast = stats
    tree = cKDTree((reference - xm) / xs)
    results = []
    model.eval()
    for start in range(0, len(seeds), batch_size):
        group = seeds[start:start + batch_size]
        envs = [TareaEmpujeT() for _ in group]
        for env, seed in zip(envs, group):
            env.reiniciar(int(seed))
        active = np.ones(len(group), bool)
        success = np.zeros(len(group), bool)
        steps = np.zeros(len(group), int)
        drift = [[] for _ in group]
        traces = [[] for _ in group]
        coverages = [[] for _ in group]
        for t in range(300):
            ids = np.flatnonzero(active)
            if not len(ids):
                break
            obs = [envs[i].observar(imagenes=False) for i in ids]
            x = np.stack([np.r_[o['observation.state'], o['observation.environment_state']] for o in obs]).astype('float32')
            distances = tree.query((x - xm) / xs, workers=1)[0]
            with torch.no_grad():
                action = model(torch.as_tensor((x - xm) / xs, device=device)).cpu().numpy() * ast + am
            for j, i in enumerate(ids):
                _, _, ok, done = envs[i].actuar(action[j])
                drift[i].append(float(distances[j]))
                pose = envs[i].env.pose()
                traces[i].append({'agent': (envs[i].env.agente() * 1000).tolist(),
                                  'object': (pose[:2] * 1000).tolist(), 'angle': float(pose[2])})
                coverages[i].append(float(cobertura(pose)))
                success[i] |= ok
                steps[i] += 1
                if done:
                    active[i] = False
        results.extend({'seed': int(seed), 'success': bool(success[i]), 'steps': int(steps[i]), 'drift': drift[i],
                        'trace': traces[i], 'coverage': coverages[i],
                        'final_coverage': coverages[i][-1] if coverages[i] else None}
                       for i, seed in enumerate(group))
    k = sum(r['success'] for r in results)
    return {'successes': k, 'n': len(results), 'wilson': list(map(float, wilson(k, len(results)))), 'episodes': results}


def experimento(root, output, n_epochs=60, seeds=(0, 1, 2), device=None):
    root, output = Path(root), Path(output)
    output.mkdir(parents=True, exist_ok=True)
    info, _, eps, _ = leer_lerobot(root)
    a, b = map(int, info['splits']['train'].split(':'))
    c, d = map(int, info['splits']['test'].split(':'))
    if not (a == 0 and b == c and d == len(eps)):
        raise ValueError('La partición esperada de l01 no está disponible')
    train, valid = eps[a:b], eps[c:d]
    x, y = np.concatenate([matriz(e) for e in train]), np.concatenate([e['action'] for e in train]).astype('float32')
    xv, yv = np.concatenate([matriz(e) for e in valid]), np.concatenate([e['action'] for e in valid]).astype('float32')
    xm, xs = normalizador(x)
    am, ast = normalizador(y)
    stats = tuple(np.asarray(z, dtype='float32') for z in (xm, xs, am, ast))
    device = torch.device(device or ('cuda' if torch.cuda.is_available() else 'cpu'))
    tx = torch.as_tensor((x-xm)/xs, device=device)
    ty = torch.as_tensor((y-am)/ast, device=device)
    vx = torch.as_tensor((xv-xm)/xs, device=device)
    vy = torch.as_tensor((yv-am)/ast, device=device)
    summary = []
    for seed in seeds:
        torch.manual_seed(int(seed))
        generator = torch.Generator(device='cpu').manual_seed(int(seed))
        net = Politica().to(device)
        optimizer = torch.optim.Adam(net.parameters(), lr=3e-4)
        snapshots = []
        for epoch in range(1, n_epochs+1):
            net.train()
            for indices in torch.randperm(len(tx), generator=generator).split(512):
                indices = indices.to(device)
                loss = (net(tx[indices]) - ty[indices]).square().mean()
                optimizer.zero_grad(set_to_none=True)
                loss.backward()
                optimizer.step()
            if epoch % 20 == 0 or epoch == n_epochs:
                net.eval()
                with torch.no_grad():
                    val = float((net(vx)-vy).square().mean().cpu())
                roll = evaluar(net, stats, list(range(10000, 10020)), x, device)
                state = {k: v.detach().cpu().clone() for k, v in net.state_dict().items()}
                snapshots.append({'epoch': epoch, 'val': val, 'k': roll['successes'], 'state': state})
                print('semilla', seed, 'época', epoch, 'MSE validación', round(val, 5), 'éxitos selección', roll['successes'], '/20', flush=True)
        best_val = min(snapshots, key=lambda s: s['val'])
        best_roll = max(snapshots, key=lambda s: (s['k'], -s['epoch']))
        record = {'seed': int(seed), 'snapshots': [{k:v for k,v in s.items() if k != 'state'} for s in snapshots]}
        for name, chosen in [('val', best_val), ('roll', best_roll)]:
            net.load_state_dict(chosen['state'])
            result = evaluar(net, stats, list(range(20000, 20100)), x, device)
            torch.save({'state_dict': chosen['state'], 'stats': stats, 'epoch': chosen['epoch'], 'seed': seed}, output / f'bc_{seed}_{name}.pt')
            record[name] = {'epoch': chosen['epoch'], **result}
            print('prueba', seed, name, result['successes'], '/100', 'Wilson', result['wilson'], flush=True)
        summary.append(record)
        (output / 'results.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding='utf-8')
    return summary
