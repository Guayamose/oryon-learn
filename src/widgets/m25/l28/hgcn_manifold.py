"""Enlaces con agregación local en la bola y factores de curvatura mixta.

Ejecutar con NumPy, NetworkX, PyTorch y geoopt. Un único origen sintético,
cuatro configuraciones geométricas/precisión por grafo; no es un benchmark amplio.
"""
import itertools
import argparse
import json
import os
from pathlib import Path
import numpy as np
import networkx as nx
import torch
from torch import nn
import geoopt

device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')


def datasets():
    tree=nx.balanced_tree(2,5)
    # Añadir conexiones entre hojas permite reservar aristas sin desconectar el entrenamiento.
    leaves=[i for i in tree if tree.degree(i)==1 and i!=0]
    tree.add_edges_from((leaves[i],leaves[(i+1)%len(leaves)]) for i in range(len(leaves)))
    grid=nx.convert_node_labels_to_integers(nx.grid_2d_graph(8,8))
    return [('árbol con ciclo de hojas',tree),('rejilla',grid)]


def split(g,seed=17):
    rng=np.random.default_rng(seed)
    tree={tuple(sorted(e)) for e in nx.minimum_spanning_edges(g,data=False)}
    extra=[tuple(sorted(e)) for e in g.edges if tuple(sorted(e)) not in tree]
    rng.shuffle(extra)
    ntest=max(1,len(extra)//4)
    test=extra[:ntest]
    train=sorted(tree|set(extra[ntest:]))
    non=list(nx.non_edges(g)); rng.shuffle(non)
    return train,test,non[:len(train)],non[len(train):len(train)+len(test)]


def sampled_delta(g, count=3000, seed=4):
    d=dict(nx.all_pairs_shortest_path_length(g)); nodes=list(g)
    rng=np.random.default_rng(seed); maximum=0
    for _ in range(count):
        a,b,c,e=rng.choice(nodes,4,replace=False)
        s=sorted((d[a][b]+d[c][e],d[a][c]+d[b][e],d[a][e]+d[b][c]))
        maximum=max(maximum,(s[2]-s[1])/2)
    return maximum


class LinkNet(nn.Module):
    def __init__(self,n,adj,kind,dtype):
        super().__init__()
        self.adj=adj
        self.kind=kind
        self.ball=geoopt.PoincareBall(c=1.0)
        # La inicialización se genera siempre en float64 y luego se convierte para comparar precisiones.
        self.features=nn.Parameter(torch.randn(n,8,device=device,dtype=torch.float64)*0.03)
        self.w1=nn.Linear(8,16,device=device,dtype=torch.float64)
        self.w2=nn.Linear(16,8,device=device,dtype=torch.float64)
        self.bias=nn.Parameter(torch.tensor(1.,device=device,dtype=torch.float64))

    def aggregate(self,z):
        if self.kind=='euclid':
            return self.adj@z
        # Cada nodo agrega logaritmos de sus vecinos en su propio tangente;
        # el resultado vuelve a la variedad con la exponencial de ese nodo.
        k=z.shape[1] if self.kind=='hyper' else z.shape[1]//2
        points=self.ball.expmap0(z[:,:k])
        tangent=self.ball.logmap(points[:,None,:],points[None,:,:])
        total=(self.adj[:,:,None]*tangent).sum(1)
        updated=self.ball.expmap(points,total)
        hyper=self.ball.logmap0(updated)
        if self.kind=='mixed':
            return torch.cat((hyper,self.adj@z[:,k:]),dim=-1)
        return hyper

    def forward(self,pairs):
        # Las transformaciones actúan en coordenadas tangentes del origen;
        # la agregación hiperbólica se hace en el tangente de cada receptor.
        h=torch.tanh(self.aggregate(self.w1(self.features)))
        z=self.aggregate(self.w2(h))
        a,b=z[pairs[:,0]],z[pairs[:,1]]
        if self.kind=='hyper':
            a=self.ball.expmap0(a); b=self.ball.expmap0(b)
            distance=self.ball.dist(a,b)
        elif self.kind=='mixed':
            ah=self.ball.expmap0(a[:,:4]);bh=self.ball.expmap0(b[:,:4])
            dh=self.ball.dist(ah,bh);de=torch.linalg.vector_norm(a[:,4:]-b[:,4:],dim=-1)
            distance=torch.sqrt(dh.square()+de.square()+1e-12)
        else: distance=torch.linalg.vector_norm(a-b,dim=-1)
        return self.bias-distance


def auc(positive,negative):
    diff=positive[:,None]-negative[None,:]
    return float(((diff>0).float()+0.5*(diff==0).float()).mean().item())


def experiment(g,kind,dtype):
    tr,te,neg_tr,neg_te=split(g)
    n=len(g)
    adj=torch.eye(n,device=device,dtype=dtype)
    for a,b in tr: adj[a,b]=1; adj[b,a]=1
    degree=adj.sum(1).rsqrt(); adj=degree[:,None]*adj*degree[None,:]
    def pairs(x): return torch.tensor(x,device=device,dtype=torch.long)
    positive,negative,testp,testn=map(pairs,(tr,neg_tr,te,neg_te))
    torch.manual_seed(12)
    model=LinkNet(n,adj,kind,dtype).to(device=device,dtype=dtype)
    opt=torch.optim.Adam(model.parameters(),lr=0.01)
    for _ in range(250):
        scores=torch.cat((model(positive),model(negative)))
        labels=torch.cat((torch.ones(len(positive),device=device,dtype=dtype),torch.zeros(len(negative),device=device,dtype=dtype)))
        loss=nn.functional.binary_cross_entropy_with_logits(scores,labels)
        opt.zero_grad(); loss.backward(); opt.step()
        if not torch.isfinite(loss): return float('nan'),False
    with torch.no_grad(): return auc(model(testp),model(testn)),bool(torch.isfinite(model(testp)).all())


if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--mode',choices=['all','mixed'],default='all')
    parser.add_argument('--threads',type=int,default=4);parser.add_argument('--output',default='hgcn_manifold_results.json');args=parser.parse_args()
    torch.set_num_threads(args.threads)
    output=Path(args.output)
    rows=json.loads(output.read_text(encoding='utf8')) if output.exists() else []
    print('geoopt',geoopt.__version__,'PyTorch',torch.__version__,'device',device,flush=True)
    for name,g in datasets():
        print(name,'nodos',len(g),'delta muestreada',sampled_delta(g),flush=True)
        for dtype in (torch.float32,torch.float64):
            for kind in (('mixed',) if args.mode=='mixed' else ('euclid','hyper','mixed')):
                key=(name,str(dtype),kind)
                if any((r['graph'],r['dtype'],r['geometry'])==key for r in rows):continue
                score,finite=experiment(g,kind,dtype)
                print('dtype',dtype,'geometría',kind,'AUC',score,'finito',finite,flush=True)
                rows.append({'graph':name,'dtype':str(dtype),'geometry':kind,'auc':score,'finite':finite,'seed':12,'steps':250})
                temp=output.with_suffix(output.suffix+'.tmp')
                with temp.open('w',encoding='utf8') as handle:
                    json.dump(rows,handle,ensure_ascii=False,indent=2);handle.flush();os.fsync(handle.fileno())
                os.replace(temp,output)
