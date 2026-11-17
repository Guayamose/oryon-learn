"""WL subtree kernel + SVM, evaluación externa de diez folds y selección interna.

python wl_nested.py --root dataset --dataset MUTAG
Requiere torch, torch-geometric, GraKeL, numpy y scikit-learn.
"""
import argparse
import numpy as np
import torch
from torch_geometric.datasets import TUDataset
from torch_geometric.data.data import Data, DataEdgeAttr, DataTensorAttr
from torch_geometric.data.storage import GlobalStorage
from grakel import GraphKernel
from sklearn.model_selection import StratifiedKFold
from sklearn.svm import SVC

def convert(data):
    adj={i:{} for i in range(data.num_nodes)}
    for u,v in data.edge_index.t().tolist(): adj[u][v]=1
    labels={i:int(row.argmax()) for i,row in enumerate(data.x)}
    return [adj,labels]

def kernels(train,other):
    model=GraphKernel(kernel=[{'name':'weisfeiler_lehman','n_iter':3},{'name':'vertex_histogram'}],normalize=True)
    return model.fit_transform(train),model.transform(other)

def run(name,root,seed=13):
    with torch.serialization.safe_globals([Data,DataEdgeAttr,DataTensorAttr,GlobalStorage]):
        dataset=TUDataset(root,name)
    graphs=[convert(g) for g in dataset]; y=np.array([int(g.y.item()) for g in dataset]); allidx=np.arange(len(y))
    outer=StratifiedKFold(10,shuffle=True,random_state=seed); results=[]
    for fold,(train,test) in enumerate(outer.split(allidx,y),1):
        inner=StratifiedKFold(3,shuffle=True,random_state=seed+fold)
        scores={c:[] for c in (.01,.1,1.,10.)}
        for tr,va in inner.split(train,y[train]):
            ids=train[tr]; validation=train[va]
            kt,kv=kernels([graphs[i] for i in ids],[graphs[i] for i in validation])
            for c in scores:
                model=SVC(C=c,kernel='precomputed').fit(kt,y[ids]);scores[c].append(model.score(kv,y[validation]))
        chosen=max(scores,key=lambda c:(np.mean(scores[c]),-c))
        kt,kv=kernels([graphs[i] for i in train],[graphs[i] for i in test]); model=SVC(C=chosen,kernel='precomputed').fit(kt,y[train]); acc=model.score(kv,y[test]);results.append(acc)
        print(name,'fold',fold,'C',chosen,'acc',round(acc,5),flush=True)
    print(name,'n',len(dataset),'media',round(float(np.mean(results)),5),'desviación poblacional',round(float(np.std(results)),5),'folds',np.round(results,5).tolist(),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--root',default='dataset');parser.add_argument('--dataset',choices=['MUTAG','PROTEINS'],default='MUTAG');parser.add_argument('--seed',type=int,default=13)
    args=parser.parse_args();run(args.dataset,args.root,args.seed)
