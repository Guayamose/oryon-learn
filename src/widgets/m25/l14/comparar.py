"""Comparación reproducible de GIN, azar, conteos y vistas marcadas.

Requiere torch, torch_geometric, numpy y networkx. Descarga ZINC oficial
si no está presente. Ejemplo: python comparar.py --root dataset --epochs 50.
"""
import argparse
import json
import time
import sys
from pathlib import Path

import networkx as nx
import numpy as np
import torch
from torch import nn
from torch_geometric.data import Batch, Data
from torch_geometric.datasets import ZINC
from torch_geometric.nn import GINConv, global_add_pool
try:
    from checkpoint import Checkpoint,gpu_start,gpu_stop,save_json
except ModuleNotFoundError:
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
    from checkpoint import Checkpoint,gpu_start,gpu_stop,save_json


def cycle_features(data):
    """Cuenta ciclos simples de longitud 3 a 6 por nodo, una vez por ciclo."""
    n = data.num_nodes
    adj = [set() for _ in range(n)]
    for u, v in data.edge_index.t().tolist():
        if u != v:
            adj[u].add(v)
            adj[v].add(u)
    counts = np.zeros((n, 4), dtype=np.float32)
    for start in range(n):
        def visit(path):
            last = path[-1]
            if len(path) >= 3 and start in adj[last] and path[1] < last:
                for v in path:
                    counts[v, len(path)-3] += 1
            if len(path) == 6:
                return
            for nxt in adj[last]:
                if nxt > start and nxt not in path:
                    visit(path + [nxt])
        for nxt in adj[start]:
            if nxt > start:
                visit([start, nxt])
    data.cycles = torch.from_numpy(counts)
    return data


def synthetic(seed=42, total=2000, n=10):
    rng = np.random.default_rng(seed)
    out = []
    for _ in range(total):
        p = rng.uniform(0.12, 0.55)
        mask = np.triu(rng.random((n, n)) < p, 1)
        A = (mask | mask.T).astype(np.int64)
        src, dst = np.nonzero(A)
        target = np.trace(A @ A @ A) // 6
        out.append(cycle_features(Data(x=torch.zeros(n, 1, dtype=torch.long),
                    edge_index=torch.tensor(np.stack([src,dst]), dtype=torch.long),
                    y=torch.tensor([float(target)]))))
    return out[:1600], out[1600:1800], out[1800:]


class Model(nn.Module):
    def __init__(self, kind, width=64, depth=3):
        super().__init__()
        self.kind = kind
        self.embed = nn.Embedding(32, width)
        self.extra = nn.Linear(4 if kind == 'gsn' else 1, width, bias=False) if kind != 'gin' else None
        self.layers = nn.ModuleList([GINConv(nn.Sequential(nn.Linear(width, width), nn.ReLU(),
                                                          nn.Linear(width, width))) for _ in range(depth)])
        self.head = nn.Sequential(nn.Linear(width, width), nn.ReLU(), nn.Linear(width, 1))

    def forward(self, batch):
        h = self.embed(batch.x[:, 0].long().clamp(0, 31))
        if self.kind == 'gsn': h = h + self.extra(batch.cycles)
        if self.kind == 'random': h = h + self.extra(torch.randn((len(h), 1), device=h.device))
        if self.kind == 'marked': h = h + self.extra(batch.rootmark)
        for layer in self.layers: h = layer(h, batch.edge_index).relu()
        return self.head(global_add_pool(h, batch.batch)).flatten()


def make_batch(graphs, marked, device):
    if not marked:
        return Batch.from_data_list(graphs).to(device), None
    xs,edges,marks,batches,owners=[],[],[],[],[]
    offset=view=0
    for owner,g in enumerate(graphs):
        n=g.num_nodes
        xs.append(g.x.repeat(n,1));marks.append(torch.eye(n).reshape(-1,1))
        edges.append((g.edge_index[:,None,:]+torch.arange(n)[None,:,None]*n+offset).reshape(2,-1))
        batches.append(torch.arange(view,view+n).repeat_interleave(n));owners.extend([owner]*n)
        offset+=n*n;view+=n
    batch=Data(x=torch.cat(xs),edge_index=torch.cat(edges,dim=1),rootmark=torch.cat(marks),batch=torch.cat(batches))
    return batch.to(device),torch.tensor(owners,device=device)


def forward(model, graphs, device, draws=1):
    batch, owners = make_batch(graphs, model.kind == 'marked', device)
    result = 0
    for _ in range(draws):
        pred = model(batch)
        if owners is not None:
            sums = torch.zeros(len(graphs),device=device).index_add_(0,owners,pred)
            counts = torch.bincount(owners,minlength=len(graphs))
            pred = sums/counts
        result = result + pred / draws
    return result


def evaluate(model, dataset, device, batch_size):
    model.eval(); errors=[]
    with torch.no_grad():
        for start in range(0,len(dataset),batch_size):
            graphs = dataset[start:start+batch_size]
            target = torch.cat([g.y.reshape(-1) for g in graphs]).to(device)
            pred=forward(model,graphs,device,draws=8 if model.kind=='random' else 1)
            errors.extend((pred-target).abs().cpu().tolist())
    return float(np.mean(errors))


def run(kind, splits, device, epochs, batch_size, seed, checkpoint_path=None, task='synthetic'):
    torch.manual_seed(seed); np.random.seed(seed)
    model=Model(kind).to(device); optimizer=torch.optim.Adam(model.parameters(),lr=0.001)
    train, val, test = splits
    best=float('inf'); best_state=None;best_epoch=0; rng=np.random.default_rng(seed)
    gpu_start(device);start=time.perf_counter();prior_time=0.;prior_peak=0;start_epoch=0
    checkpoint=Checkpoint(checkpoint_path,{'task':'comparison-'+task,'kind':kind,'epochs':epochs,'batch':batch_size,'seed':seed,'device':device.type},device) if checkpoint_path else None
    saved=checkpoint.load(model,optimizer,rng) if checkpoint else None
    if saved:
        start_epoch=saved['epoch'];best=saved['best'];best_state=saved['best_state'];best_epoch=saved['best_epoch'];prior_time=saved['elapsed'];prior_peak=saved['peak']
    for epoch in range(start_epoch,epochs):
        model.train()
        for ids in np.array_split(rng.permutation(len(train)), int(np.ceil(len(train)/batch_size))):
            graphs=[train[int(i)] for i in ids]
            target=torch.cat([g.y.reshape(-1) for g in graphs]).to(device)
            optimizer.zero_grad(set_to_none=True)
            loss=(forward(model,graphs,device)-target).abs().mean()
            loss.backward(); optimizer.step()
        score=evaluate(model,val,device,batch_size)
        if score < best:
            best=score;best_epoch=epoch+1; best_state={k:v.detach().cpu().clone() for k,v in model.state_dict().items()}
        if checkpoint:checkpoint.save(model,optimizer,rng,epoch+1,best,best_state,best_epoch,prior_time+time.perf_counter()-start,gpu_stop(device,prior_peak))
        print(kind,'epoch',epoch+1,'val_mae',round(score,5),flush=True)
    model.load_state_dict(best_state); test_mae=evaluate(model,test,device,batch_size)
    peak=gpu_stop(device,prior_peak)
    return {'model':kind,'val_mae':best,'test_mae':test_mae,'seconds':prior_time+time.perf_counter()-start,
            'peak_allocated_bytes':peak,'epochs':epochs,'seed':seed,'best_epoch':best_epoch,'batch_size':batch_size,'device':device.type}


def main():
    p=argparse.ArgumentParser(); p.add_argument('--root',default='dataset'); p.add_argument('--epochs',type=int,default=50)
    p.add_argument('--batch-size',type=int,default=16); p.add_argument('--seed',type=int,default=42)
    p.add_argument('--task',choices=['zinc','synthetic'],default='zinc'); p.add_argument('--model',choices=['gin','random','gsn','marked','all'],default='all')
    p.add_argument('--device',choices=['cuda','cpu'],default='cuda',help='cpu permite comparar el mismo cálculo en un solo hilo')
    p.add_argument('--output',default='comparison.json'); a=p.parse_args()
    if a.device=='cuda' and not torch.cuda.is_available(): raise RuntimeError('CUDA no está disponible')
    if a.device=='cpu':torch.set_num_threads(1)
    device=torch.device(a.device)
    output=Path(a.output);stored=json.loads(output.read_text(encoding='utf-8')) if output.exists() else {'task':a.task,'results':[]}
    if stored['task']!=a.task or any(r['seed']!=a.seed or r['epochs']!=a.epochs or r.get('batch_size',16)!=a.batch_size or r.get('device','cuda')!=a.device for r in stored['results']):raise ValueError('El archivo de resultados pertenece a otra tarea, dispositivo, semilla, lote o presupuesto')
    results=stored['results']
    if a.task=='zinc':
        splits=[]
        need_cycles=a.model in ('all','gsn') and not any(r['model']=='gsn' for r in results)
        for split in ('train','val','test'):
            ds=ZINC(a.root,subset=True,split=split)
            splits.append([cycle_features(ds[i]) if need_cycles else ds[i] for i in range(len(ds))])
    else: splits=synthetic(a.seed)
    for kind in (['gin','random','gsn','marked'] if a.model=='all' else [a.model]):
        if any(r['model']==kind for r in results):continue
        results.append(run(kind,splits,device,a.epochs,a.batch_size,a.seed,str(output)+'.'+kind+'.checkpoint',a.task))
        save_json(output,{'task':a.task,'results':results})
    print(json.dumps(results,indent=2))


if __name__=='__main__': main()
