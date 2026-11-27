"""Cabezas MSE, mezcla y categorías para el contrato de empuje de p13-l01."""
import json
from pathlib import Path
import numpy as np
import torch
from torch import nn
from scipy.spatial import cKDTree
from p13_pusht import TareaEmpujeT, leer_lerobot, cobertura, wilson
from p13_bc import matriz, normalizador, Politica


def mdn_nll(logits, mu, log_sigma, action):
    log_sigma = log_sigma.clamp(-5, 2)
    per_dim = -0.5*((action.unsqueeze(-2)-mu)/log_sigma.exp()).square() - log_sigma - 0.5*np.log(2*np.pi)
    return -torch.logsumexp(torch.log_softmax(logits, -1) + per_dim.sum(-1), dim=-1).mean()


class Mezcla(nn.Module):
    def __init__(self, k=5):
        super().__init__()
        self.k = k
        self.body = nn.Sequential(nn.Linear(18, 256), nn.ReLU(), nn.Linear(256, 256), nn.ReLU())
        self.head = nn.Linear(256, 5*k)
    def forward(self, x):
        out = self.head(self.body(x))
        k = self.k
        return out[:, :k], out[:, k:3*k].reshape(-1, k, 2), out[:, 3*k:].reshape(-1, k, 2)


class Discreta(nn.Module):
    def __init__(self, bins=21):
        super().__init__()
        self.bins = bins
        self.net = nn.Sequential(nn.Linear(18, 256), nn.ReLU(), nn.Linear(256, 256), nn.ReLU(), nn.Linear(256, 2*bins))
    def forward(self, x):
        return self.net(x).reshape(-1, 2, self.bins)


def etiquetas_discretas(y, lo, hi, bins):
    width = torch.clamp(hi-lo, min=1e-6)
    return torch.floor((y-lo)/width*bins).long().clamp(0, bins-1)


def diversidad_vecinos(episodes, xm, xs, am, ast, max_dist=0.5):
    """Distancia de acciones a vecinos de otros episodios cercanos: diagnóstico, no prueba de igualdad de estados."""
    xx = np.concatenate([matriz(ep) for ep in episodes])
    yy = np.concatenate([ep['action'] for ep in episodes]).astype('float32')
    ids = np.concatenate([np.full(len(ep['action']), i) for i, ep in enumerate(episodes)])
    x = (xx-xm)/xs
    y = (yy-am)/ast
    tree = cKDTree(x)
    distances, neighbors = tree.query(x, k=min(40, len(x)), workers=1)
    differences = []
    count = 0
    for i in range(len(x)):
        available = np.flatnonzero((ids[neighbors[i]] != ids[i]) & (distances[i] <= max_dist))
        if len(available):
            j = neighbors[i, available[0]]
            differences.append(float(np.linalg.norm(y[i]-y[j])))
            count += 1
    return {'n_states': len(x), 'n_with_other_episode_neighbor': count,
            'threshold': max_dist, 'median_action_distance': float(np.median(differences)) if differences else None}


def evaluar_modelo(model, family, stats, seeds, device, lo=None, hi=None, bins=21, batch_size=32):
    xm, xs, am, ast = stats
    model.eval()
    results = []
    for start in range(0, len(seeds), batch_size):
        group = seeds[start:start+batch_size]
        envs = [TareaEmpujeT() for _ in group]
        for env, seed in zip(envs, group):
            env.reiniciar(int(seed))
        active = np.ones(len(group), bool)
        choice = np.full(len(group), -1, dtype=int)
        rngs = [np.random.default_rng(int(seed)+1000000) for seed in group]
        records = [{'seed': int(seed), 'success': False, 'steps': 0, 'coverage': [], 'trace': [], 'mode': None, 'initial_delta_x': None} for seed in group]
        with torch.no_grad():
            for t in range(300):
                ids = np.flatnonzero(active)
                if len(ids) == 0:
                    break
                obs = [envs[i].observar(False) for i in ids]
                x = np.stack([np.r_[o['observation.state'], o['observation.environment_state']] for o in obs]).astype('float32')
                tx = torch.as_tensor((x-xm)/xs, device=device)
                if family == 'mse':
                    a = model(tx).cpu().numpy()
                elif family == 'mixture':
                    logits, means, _ = model(tx)
                    probs = torch.softmax(logits, -1).cpu().numpy()
                    means = means.cpu().numpy()
                    for j, i in enumerate(ids):
                        if choice[i] < 0:
                            choice[i] = rngs[i].choice(model.k, p=probs[j]/probs[j].sum())
                            records[i]['mode'] = int(choice[i])
                    a = means[np.arange(len(ids)), choice[ids]]
                elif family == 'discrete':
                    cats = model(tx).argmax(-1).cpu().numpy()
                    a = lo + (cats+0.5)*(hi-lo)/bins
                else:
                    raise ValueError(family)
                a = a * ast + am
                for j, i in enumerate(ids):
                    if t == 0:
                        records[i]['initial_delta_x'] = float(a[j, 0]-x[j, 0])
                    _, _, ok, done = envs[i].actuar(a[j])
                    pose = envs[i].env.pose()
                    records[i]['success'] |= bool(ok)
                    records[i]['steps'] += 1
                    records[i]['coverage'].append(cobertura(pose))
                    records[i]['trace'].append({'agent': (envs[i].env.agente()*1000).tolist(),
                                                'object': (pose[:2]*1000).tolist(), 'angle': float(pose[2])})
                    if done:
                        active[i] = False
        results.extend(records)
    k = sum(r['success'] for r in results)
    return {'n': len(results), 'successes': k, 'wilson': list(map(float, wilson(k, len(results)))), 'episodes': results}


def experimento(root, output, seeds=(0, 1, 2), epochs=60, eval_seeds=None):
    info, _, episodes, _ = leer_lerobot(root)
    n = int(info['splits']['train'].split(':')[1])
    train, valid = episodes[:n], episodes[n:]
    x, y = np.concatenate([matriz(e) for e in train]), np.concatenate([e['action'] for e in train]).astype('float32')
    xv, yv = np.concatenate([matriz(e) for e in valid]), np.concatenate([e['action'] for e in valid]).astype('float32')
    xm, xs = normalizador(x)
    am, ast = normalizador(y)
    stats = tuple(np.asarray(s, dtype='float32') for s in (xm, xs, am, ast))
    diag = diversidad_vecinos(train, *stats)
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    tx, ty = torch.as_tensor((x-xm)/xs, device=device), torch.as_tensor((y-am)/ast, device=device)
    vx, vy = torch.as_tensor((xv-xm)/xs, device=device), torch.as_tensor((yv-am)/ast, device=device)
    lo, hi = ty.min(0).values, ty.max(0).values
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    test_seeds = list(range(20000, 20100)) if eval_seeds is None else list(eval_seeds)
    records = []
    for seed in seeds:
        for family in ('mse', 'mixture', 'discrete'):
            torch.manual_seed(int(seed))
            generator = torch.Generator(device='cpu').manual_seed(int(seed))
            model = {'mse': Politica, 'mixture': Mezcla, 'discrete': Discreta}[family]().to(device)
            optimizer = torch.optim.Adam(model.parameters(), lr=3e-4)
            best, state = float('inf'), None
            def loss_for(inputs, targets):
                if family == 'mse':
                    return (model(inputs)-targets).square().mean()
                if family == 'mixture':
                    return mdn_nll(*model(inputs), targets)
                logits = model(inputs)
                labels = etiquetas_discretas(targets, lo, hi, model.bins)
                return nn.functional.cross_entropy(logits.reshape(-1, model.bins), labels.reshape(-1))
            for epoch in range(1, epochs+1):
                model.train()
                for idx in torch.randperm(len(tx), generator=generator).split(512):
                    idx = idx.to(device)
                    loss = loss_for(tx[idx], ty[idx])
                    optimizer.zero_grad(set_to_none=True)
                    loss.backward()
                    optimizer.step()
                model.eval()
                with torch.no_grad():
                    val = float(loss_for(vx, vy).cpu())
                if val < best:
                    best = val
                    state = {k: v.detach().cpu().clone() for k,v in model.state_dict().items()}
                if epoch % 20 == 0 or epoch == epochs:
                    print('seed', seed, family, 'epoch', epoch, 'validation', val, flush=True)
            model.load_state_dict(state)
            roll = evaluar_modelo(model, family, stats, test_seeds, device,
                                  lo.cpu().numpy(), hi.cpu().numpy())
            record = {'seed': seed, 'family': family, 'validation_loss': best, 'diagnostic': diag, 'rollouts': roll}
            records.append(record)
            name = f'{family}-{seed}'
            torch.save({'state_dict': state, 'stats': stats, 'lo': lo.cpu(), 'hi': hi.cpu(), 'family': family}, output / (name+'.pt'))
            (output / 'results.json').write_text(json.dumps(records, ensure_ascii=False), encoding='utf-8')
            print(name, roll['successes'], '/', roll['n'], flush=True)
    return records
