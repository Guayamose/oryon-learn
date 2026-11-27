"""Misma línea base de p13-l02, entrenada en un prefijo de episodios."""
import json
from pathlib import Path
import numpy as np
import torch
from p13_pusht import leer_lerobot
from p13_bc import Politica, matriz, normalizador, evaluar


def experimento(root, output, n_train, n_epochs=20, seeds=(0, 1, 2), device=None):
    info, _, eps, _ = leer_lerobot(root)
    a, b = map(int, info['splits']['train'].split(':'))
    c, d = map(int, info['splits']['test'].split(':'))
    if not (a == 0 and b == c and d == len(eps) and 1 <= n_train <= b-a):
        raise ValueError('Partición o tamaño incompatibles')
    train, valid = eps[a:a+n_train], eps[c:d]
    x = np.concatenate([matriz(e) for e in train])
    y = np.concatenate([e['action'] for e in train]).astype('float32')
    xv = np.concatenate([matriz(e) for e in valid])
    yv = np.concatenate([e['action'] for e in valid]).astype('float32')
    xm, xs = normalizador(x)
    am, ast = normalizador(y)
    stats = tuple(np.asarray(v, dtype='float32') for v in (xm, xs, am, ast))
    device = torch.device(device or ('cuda' if torch.cuda.is_available() else 'cpu'))
    tx, ty = torch.as_tensor((x-xm)/xs, device=device), torch.as_tensor((y-am)/ast, device=device)
    vx, vy = torch.as_tensor((xv-xm)/xs, device=device), torch.as_tensor((yv-am)/ast, device=device)
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    records = []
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
                loss = (net(tx[indices])-ty[indices]).square().mean()
                optimizer.zero_grad(set_to_none=True)
                loss.backward()
                optimizer.step()
            if epoch % 20 == 0 or epoch == n_epochs:
                net.eval()
                with torch.no_grad():
                    val = float((net(vx)-vy).square().mean().cpu())
                roll = evaluar(net, stats, list(range(10000, 10020)), x, device)
                state = {k:v.detach().cpu().clone() for k,v in net.state_dict().items()}
                snapshots.append({'epoch': epoch, 'val': val, 'k': roll['successes'], 'state': state})
        chosen = min(snapshots, key=lambda s:s['val'])
        net.load_state_dict(chosen['state'])
        result = evaluar(net, stats, list(range(20000, 20100)), x, device)
        torch.save({'state_dict': chosen['state'], 'stats': stats, 'epoch': chosen['epoch'], 'seed': seed}, output/f'bc-{seed}.pt')
        record = {'seed': int(seed), 'n_train': n_train, 'val': {'epoch': chosen['epoch'], **result}}
        records.append(record)
        (output/'results.json').write_text(json.dumps(records, ensure_ascii=False), encoding='utf-8')
        print('estado', n_train, 'semilla', seed, result['successes'], '/', result['n'], flush=True)
    return records
