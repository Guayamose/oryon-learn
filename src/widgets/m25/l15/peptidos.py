"""GCN con recableado espectral o nodo virtual en Peptides-func de LRGB."""
import argparse,json,time,sys
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from sklearn.metrics import average_precision_score
from torch_geometric.data import Batch
from torch_geometric.datasets import LRGBDataset
from torch_geometric.nn import GCNConv,global_add_pool
try:
    from checkpoint import Checkpoint,gpu_start,gpu_stop,save_json
except ModuleNotFoundError:
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
    from checkpoint import Checkpoint,gpu_start,gpu_stop,save_json

def rewire(graph,kind,seed):
    graph=graph.clone();n=graph.num_nodes
    if kind=='virtual':
        graph.x=torch.cat([graph.x,torch.zeros((1,graph.x.shape[1]),dtype=graph.x.dtype)],0)
        nodes=torch.arange(n,dtype=torch.long);hub=torch.full((n,),n,dtype=torch.long)
        graph.edge_index=torch.cat([graph.edge_index,torch.stack([nodes,hub]),torch.stack([hub,nodes])],1)
        graph.is_virtual=torch.cat([torch.zeros(n),torch.ones(1)])
    else:
        graph.is_virtual=torch.zeros(n)
        if kind=='spectral':
            A=np.zeros((n,n),dtype=np.float64)
            for u,v in graph.edge_index.T.tolist():
                if u!=v:A[u,v]=A[v,u]=1
            d=A.sum(1)
            if n>1 and np.all(d>0):
                # Iteración perezosa: evita que un autovalor negativo domine por módulo.
                S=A/np.sqrt(np.outer(d,d));stationary=np.sqrt(d);stationary/=np.linalg.norm(stationary)
                x=np.random.default_rng(seed).normal(size=n);x-=stationary*(stationary@x);x/=np.linalg.norm(x)
                for _ in range(10):
                    x=.5*(x+S@x);x-=stationary*(stationary@x);x/=max(np.linalg.norm(x),1e-12)
                y=x/np.sqrt(1+d);scores=np.outer(y,y);scores[A>0]=np.inf;np.fill_diagonal(scores,np.inf)
                u,v=np.unravel_index(np.argmin(scores),scores.shape)
                if np.isfinite(scores[u,v]):
                    extra=torch.tensor([[u,v],[v,u]],dtype=torch.long);graph.edge_index=torch.cat([graph.edge_index,extra],1)
    return graph

class Model(nn.Module):
    def __init__(self,width=32,depth=5):
        super().__init__();self.embed=nn.ModuleList([nn.Embedding(512,width) for _ in range(9)])
        self.virtual=nn.Linear(1,width,bias=False);self.layers=nn.ModuleList([GCNConv(width,width) for _ in range(depth)])
        self.head=nn.Sequential(nn.Linear(width,width),nn.ReLU(),nn.Linear(width,10))
    def forward(self,b):
        if int(b.x.max())>=512 or int(b.x.min())<0:raise ValueError('categoría fuera del vocabulario esperado')
        h=sum(embedding(b.x[:,i].long()) for i,embedding in enumerate(self.embed))+self.virtual(b.is_virtual[:,None])
        for layer in self.layers:h=F.relu(h+layer(h,b.edge_index))
        return self.head(global_add_pool(h,b.batch))

def evaluate(model,data,batch,device):
    model.eval();ys=[];ps=[]
    with torch.no_grad():
        for i in range(0,len(data),batch):
            b=Batch.from_data_list(data[i:i+batch]).to(device);ys.append(b.y.cpu().numpy());ps.append(torch.sigmoid(model(b)).cpu().numpy())
    y=np.concatenate(ys);p=np.concatenate(ps)
    aps=[]
    for c in range(y.shape[1]):
        valid=np.isfinite(y[:,c])
        if valid.any() and np.any(y[valid,c]==1):aps.append(average_precision_score(y[valid,c],p[valid,c]))
    return float(np.mean(aps))

def train(kind,splits,epochs,batch,seed,device,checkpoint_path=None):
    train,val,test=splits;torch.manual_seed(seed);rng=np.random.default_rng(seed)
    model=Model().to(device);opt=torch.optim.Adam(model.parameters(),lr=.001);best=-1.;state=None;best_epoch=0
    gpu_start(device);start=time.perf_counter();prior_time=0.;prior_peak=0;start_epoch=0
    checkpoint=Checkpoint(checkpoint_path,{'task':'peptides','kind':kind,'sizes':[len(train),len(val),len(test)],'epochs':epochs,'batch':batch,'seed':seed,'device':device.type},device) if checkpoint_path else None
    saved=checkpoint.load(model,opt,rng) if checkpoint else None
    if saved:
        start_epoch=saved['epoch'];best=saved['best'];state=saved['best_state'];best_epoch=saved['best_epoch'];prior_time=saved['elapsed'];prior_peak=saved['peak']
    for epoch in range(start_epoch+1,epochs+1):
        model.train()
        for ids in np.array_split(rng.permutation(len(train)),int(np.ceil(len(train)/batch))):
            b=Batch.from_data_list([train[int(i)] for i in ids]).to(device);opt.zero_grad(set_to_none=True)
            logits=model(b);mask=torch.isfinite(b.y);loss=F.binary_cross_entropy_with_logits(logits[mask],b.y[mask].float())
            loss.backward();opt.step()
        ap=evaluate(model,val,batch,device)
        if ap>best:best=ap;best_epoch=epoch;state={k:v.detach().cpu().clone() for k,v in model.state_dict().items()}
        if checkpoint:checkpoint.save(model,opt,rng,epoch,best,state,best_epoch,prior_time+time.perf_counter()-start,gpu_stop(device,prior_peak))
        print(kind,'epoch',epoch,'validation AP',ap,flush=True)
    model.load_state_dict(state);test_ap=evaluate(model,test,batch,device);peak=gpu_stop(device,prior_peak)
    return {'kind':kind,'epochs':epochs,'seed':seed,'best_epoch':best_epoch,'validation_ap':best,'test_ap':test_ap,
            'seconds':prior_time+time.perf_counter()-start,'peak_allocated_bytes':peak,'sizes':[len(train),len(val),len(test)],'batch_size':batch,'device':device.type}

def main():
    p=argparse.ArgumentParser();p.add_argument('--root',default='dataset/LRGB');p.add_argument('--epochs',type=int,default=50)
    p.add_argument('--batch-size',type=int,default=32);p.add_argument('--seed',type=int,default=42);p.add_argument('--output',default='peptides.json')
    p.add_argument('--limit',type=int,default=0,help='Solo diagnóstico rápido; 0 usa cada split completo')
    p.add_argument('--device',choices=['cuda','cpu'],default='cuda');a=p.parse_args()
    if a.device=='cuda' and not torch.cuda.is_available():raise RuntimeError('CUDA no está disponible')
    if a.device=='cpu':torch.set_num_threads(1)
    raw=[LRGBDataset(a.root,'Peptides-func',split=s) for s in ('train','val','test')];output=Path(a.output)
    results=json.loads(output.read_text(encoding='utf-8')) if output.exists() else []
    expected=[min(a.limit,len(ds)) if a.limit else len(ds) for ds in raw]
    if any(r['seed']!=a.seed or r['epochs']!=a.epochs or r.get('batch_size')!=a.batch_size or r.get('sizes')!=expected or r.get('device','cuda')!=a.device for r in results):raise ValueError('El archivo de resultados pertenece a otra configuración')
    for kind in ('base','spectral','virtual'):
        if any(r['kind']==kind for r in results):continue
        splits=[]
        for ds in raw:
            length=min(a.limit,len(ds)) if a.limit else len(ds)
            splits.append([rewire(ds[i],kind,a.seed+i) for i in range(length)])
        result=train(kind,splits,a.epochs,a.batch_size,a.seed,torch.device(a.device),str(output)+'.'+kind+'.checkpoint')
        results.append(result);save_json(output,results);print(json.dumps(result),flush=True)

if __name__=='__main__':main()
