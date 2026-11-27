"""Tree-NeighborsMatch con atajos espectrales y nodo virtual, en PyG."""
import argparse
import json
import time
import sys
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torch_geometric.data import Data,Batch
from torch_geometric.nn import GCNConv
try:
    from checkpoint import Checkpoint,gpu_start,gpu_stop,save_json
except ModuleNotFoundError:
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
    from checkpoint import Checkpoint,gpu_start,gpu_stop,save_json


def tree(depth):
    n=2**(depth+1)-1
    return n,[(i,(i-1)//2) for i in range(1,n)]

def fosr_exact(n,edges,count):
    """Puntuación FoSR con segundo autovector exacto, recalculado en cada paso."""
    A=np.zeros((n,n))
    for i,j in edges:A[i,j]=A[j,i]=1
    extra=[]
    for _ in range(count):
        d=A.sum(1);S=A/np.sqrt(np.outer(d,d));_,V=np.linalg.eigh(S);x=V[:,-2]
        score=np.outer(x/np.sqrt(1+d),x/np.sqrt(1+d));score[A>0]=np.inf;np.fill_diagonal(score,np.inf)
        i,j=np.unravel_index(np.argmin(score),score.shape);A[i,j]=A[j,i]=1;extra.append((int(i),int(j)))
    return extra

def make_data(depth,total,seed,kind,rewiring=4):
    n,edges=tree(depth);leaves=2**depth;first=n-leaves
    if kind=='spectral':edges=edges+fosr_exact(n,edges,rewiring)
    size=n
    if kind=='virtual': edges=edges+[(i,n) for i in range(n)];size=n+1
    directed=edges+[(v,u) for u,v in edges];edge_index=torch.tensor(directed,dtype=torch.long).T.contiguous()
    rng=np.random.default_rng(seed);dataset=[]
    for _ in range(total):
        counts=rng.permutation(leaves);labels=rng.permutation(leaves);query=int(rng.integers(leaves))
        target=int(labels[np.flatnonzero(counts==query)[0]])
        x=torch.zeros(size,3+2*leaves);x[0,0]=1;x[0,3+query]=1;x[1:first,1]=1
        for i in range(leaves):
            v=first+i;x[v,2]=1;x[v,3+int(counts[i])]=1;x[v,3+leaves+int(labels[i])]=1
        dataset.append(Data(x=x,edge_index=edge_index,y=torch.tensor([target])))
    return dataset


class Model(nn.Module):
    def __init__(self,inputs,classes,depth,width=32):
        super().__init__();self.input=nn.Linear(inputs,width)
        self.layers=nn.ModuleList([GCNConv(width,width) for _ in range(depth+1)])
        self.norms=nn.ModuleList([nn.LayerNorm(width) for _ in self.layers]);self.output=nn.Linear(width,classes)
    def forward(self,b):
        h=self.input(b.x).relu()
        for conv,norm in zip(self.layers,self.norms):h=norm(h+conv(h,b.edge_index).relu())
        return self.output(h[b.ptr[:-1]])

def pack(graphs,device):
    """Todos los ejemplos comparten topología; concatena sus señales sin duplicar objetos de lote."""
    size=graphs[0].num_nodes;count=len(graphs);edge=graphs[0].edge_index
    if any(g.num_nodes!=size or g.edge_index.data_ptr()!=edge.data_ptr() for g in graphs):
        return Batch.from_data_list(graphs).to(device)
    offsets=torch.arange(count,dtype=torch.long)*size
    edges=(edge[:,None,:]+offsets[None,:,None]).reshape(2,-1)
    data=Data(x=torch.cat([g.x for g in graphs]),edge_index=edges,y=torch.cat([g.y for g in graphs]),
              ptr=torch.arange(count+1,dtype=torch.long)*size)
    return data.to(device)

def evaluate(model,data,batch_size,device):
    model.eval();correct=0
    with torch.no_grad():
        for start in range(0,len(data),batch_size):
            b=pack(data[start:start+batch_size],device)
            correct+=(model(b).argmax(1)==b.y).sum().item()
    return correct/len(data)

def run(kind,depth,train,val,test,epochs,batch,seed,device,checkpoint_path=None):
    torch.manual_seed(seed);rng=np.random.default_rng(seed)
    model=Model(train[0].num_features,2**depth,depth).to(device);opt=torch.optim.Adam(model.parameters(),lr=.001)
    best=-1.;state=None;best_epoch=0;gpu_start(device);start=time.perf_counter();prior_time=0.;prior_peak=0;start_epoch=0
    checkpoint=Checkpoint(checkpoint_path,{'task':'neighbors','kind':kind,'depth':depth,'sizes':[len(train),len(val),len(test)],'epochs':epochs,'batch':batch,'seed':seed,'device':device.type},device) if checkpoint_path else None
    saved=checkpoint.load(model,opt,rng) if checkpoint else None
    if saved:
        start_epoch=saved['epoch'];best=saved['best'];state=saved['best_state'];best_epoch=saved['best_epoch'];prior_time=saved['elapsed'];prior_peak=saved['peak']
    for ep in range(start_epoch+1,epochs+1):
        model.train()
        for ids in np.array_split(rng.permutation(len(train)),int(np.ceil(len(train)/batch))):
            b=pack([train[int(i)] for i in ids],device)
            opt.zero_grad(set_to_none=True);loss=F.cross_entropy(model(b),b.y);loss.backward();opt.step()
        score=evaluate(model,val,batch,device)
        if score>best:best=score;best_epoch=ep;state={k:v.detach().cpu().clone() for k,v in model.state_dict().items()}
        if checkpoint:checkpoint.save(model,opt,rng,ep,best,state,best_epoch,prior_time+time.perf_counter()-start,gpu_stop(device,prior_peak))
        print(kind,'epoch',ep,'validation',score,flush=True)
    model.load_state_dict(state);tr=evaluate(model,train,batch,device);te=evaluate(model,test,batch,device);peak=gpu_stop(device,prior_peak)
    return {'kind':kind,'depth':depth,'epochs':epochs,'best_epoch':best_epoch,'validation_accuracy':best,
            'train_accuracy':tr,'test_accuracy':te,'seed':seed,'seconds':prior_time+time.perf_counter()-start,
            'peak_allocated_bytes':peak,'batch_size':batch,'sizes':[len(train),len(val),len(test)],'device':device.type}

def main():
    p=argparse.ArgumentParser();p.add_argument('--depth',type=int,default=4);p.add_argument('--train',type=int,default=16000)
    p.add_argument('--val',type=int,default=2000);p.add_argument('--test',type=int,default=2000)
    p.add_argument('--epochs',type=int,default=50);p.add_argument('--batch-size',type=int,default=128)
    p.add_argument('--seed',type=int,default=42);p.add_argument('--output',default='neighborsmatch.json')
    p.add_argument('--device',choices=['cuda','cpu'],default='cuda');a=p.parse_args()
    if a.device=='cuda' and not torch.cuda.is_available():raise RuntimeError('CUDA no está disponible')
    if a.device=='cpu':torch.set_num_threads(1)
    output=Path(a.output);results=json.loads(output.read_text(encoding='utf-8')) if output.exists() else []
    if any(r['seed']!=a.seed or r['epochs']!=a.epochs or r['depth']!=a.depth or r.get('batch_size',128)!=a.batch_size or r.get('sizes')!=[a.train,a.val,a.test] or r.get('device','cuda')!=a.device for r in results):raise ValueError('El archivo de resultados pertenece a otra configuración')
    for mode in ('base','spectral','virtual'):
        if any(r['kind']==mode for r in results):continue
        train=make_data(a.depth,a.train,a.seed,mode);val=make_data(a.depth,a.val,a.seed+1,mode);test=make_data(a.depth,a.test,a.seed+2,mode)
        result=run(mode,a.depth,train,val,test,a.epochs,a.batch_size,a.seed,torch.device(a.device),str(output)+'.'+mode+'.checkpoint')
        results.append(result);save_json(output,results);print(json.dumps(result),flush=True)

if __name__=='__main__':main()
