"""Compara profundidad en Cora y Roman-empire con divisiones públicas.

Ejemplo: python profundidad.py --dataset cora --root dataset --epochs 50
Requiere PyTorch, PyTorch Geometric y CUDA; no usa datos de test para selección.
"""
import argparse
import json
import time
from pathlib import Path
import torch
from torch import nn
from torch.nn import functional as F
from torch_geometric.datasets import Planetoid, HeterophilousGraphDataset
from torch_geometric.nn import GCNConv, GCN2Conv
from torch_geometric.nn.conv.gcn_conv import gcn_norm


class DeepGCN(nn.Module):
    def __init__(self, input_dim, classes, depth, mode, width=32, dropout=.5):
        super().__init__()
        self.mode=mode; self.dropout=dropout
        self.input=nn.Linear(input_dim,width)
        if mode=='gcnii':
            self.layers=nn.ModuleList([GCN2Conv(width,alpha=.1,theta=.5,layer=i+1,cached=True) for i in range(depth)])
        else:
            self.layers=nn.ModuleList([GCNConv(width,width,cached=True) for _ in range(depth)])
        self.output=nn.Linear(width*depth if mode=='jk' else width,classes)

    def forward(self,x,edge_index,collect=False):
        x0=F.relu(self.input(F.dropout(x,p=self.dropout,training=self.training))); x=x0
        states=[]
        for layer in self.layers:
            z=F.dropout(x,p=self.dropout,training=self.training)
            if self.mode=='gcnii': z=layer(z,x0,edge_index)
            else: z=layer(z,edge_index)
            if self.mode=='residual': z=z+x
            x=F.relu(z)
            if self.mode=='jk' or collect: states.append(x)
        z=torch.cat(states,dim=-1) if self.mode=='jk' else x
        return self.output(F.dropout(z,p=self.dropout,training=self.training)),states


def diagnostics(h, edge_index):
    n=h.size(0)
    idx,weight=gcn_norm(edge_index,num_nodes=n,add_self_loops=True,dtype=h.dtype)
    src,dst=idx
    propagated=torch.zeros_like(h).index_add_(0,dst,h[src]*weight[:,None])
    energy=(h*(h-propagated)).sum().item()/n
    singular=torch.linalg.svdvals(h-h.mean(dim=0,keepdim=True)).float()
    p=singular/singular.sum().clamp_min(1e-20)
    rank=torch.exp(-(p*torch.log(p.clamp_min(1e-20))).sum()).item()
    return {'energy_per_node':energy,'effective_rank':rank}


def run(data,mode,depth,epochs,seed,device):
    torch.manual_seed(seed); torch.cuda.manual_seed_all(seed)
    model=DeepGCN(data.num_features,int(data.y.max())+1,depth,mode).to(device)
    opt=torch.optim.Adam(model.parameters(),lr=.01,weight_decay=5e-4)
    train=data.train_mask if data.train_mask.ndim==1 else data.train_mask[:,0]
    val=data.val_mask if data.val_mask.ndim==1 else data.val_mask[:,0]
    test=data.test_mask if data.test_mask.ndim==1 else data.test_mask[:,0]
    best=-1.; best_epoch=0; state=None
    torch.cuda.reset_peak_memory_stats(device);torch.cuda.synchronize(device);start=time.perf_counter()
    for epoch in range(1,epochs+1):
        model.train();opt.zero_grad(set_to_none=True)
        logits,_=model(data.x,data.edge_index)
        loss=F.cross_entropy(logits[train],data.y[train]);loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
        opt.step();model.eval()
        with torch.no_grad():
            logits,_=model(data.x,data.edge_index)
            score=(logits[val].argmax(1)==data.y[val]).float().mean().item()
        if score>best:
            best=score;best_epoch=epoch;state={k:v.detach().cpu().clone() for k,v in model.state_dict().items()}
    model.load_state_dict(state);model.eval()
    with torch.no_grad():
        logits,states=model(data.x,data.edge_index,collect=True)
        score=(logits[test].argmax(1)==data.y[test]).float().mean().item()
        diag=[diagnostics(h,data.edge_index) for h in states]
    torch.cuda.synchronize(device)
    result={'mode':mode,'depth':depth,'epochs':epochs,'seed':seed,'best_epoch':best_epoch,
            'validation_accuracy':best,'test_accuracy':score,'seconds':time.perf_counter()-start,
            'peak_allocated_bytes':torch.cuda.max_memory_allocated(device),'layer_diagnostics':diag}
    print(json.dumps({k:v for k,v in result.items() if k!='layer_diagnostics'}),flush=True)
    return result


def main():
    p=argparse.ArgumentParser();p.add_argument('--dataset',choices=['cora','roman'],required=True)
    p.add_argument('--root',default='dataset');p.add_argument('--epochs',type=int,default=50)
    p.add_argument('--seed',type=int,default=42);p.add_argument('--depths',type=int,nargs='+',default=[2,4,8,16,32,64])
    p.add_argument('--modes',nargs='+',choices=['gcn','residual','jk','gcnii'],default=['gcn','residual','jk','gcnii'])
    p.add_argument('--output',default='depth-results.json');a=p.parse_args()
    if not torch.cuda.is_available(): raise RuntimeError('Esta comparación necesita CUDA')
    if a.dataset=='cora': d=Planetoid(a.root,'Cora',split='public')[0]
    else: d=HeterophilousGraphDataset(a.root,'Roman-empire')[0]
    device=torch.device('cuda');d=d.to(device);results=[]
    for depth in a.depths:
        for mode in a.modes:
            results.append(run(d,mode,depth,a.epochs,a.seed,device))
            Path(a.output).write_text(json.dumps({'dataset':a.dataset,'results':results},indent=2),encoding='utf-8')


if __name__=='__main__': main()
