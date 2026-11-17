"""Comparación diagnóstica reproducible: dos folds internos y diez externos en TU.

OGB usa su split scaffold oficial y diez semillas. Solo una época por candidato;
estas cifras no son convergencia ni una reproducción numérica de Errica et al.
python gnn_nested.py --root dataset --dataset MUTAG --model GIN
python gnn_nested.py --root dataset --dataset ogbg-molhiv --model GIN
"""
import argparse,copy
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
from torch_geometric.datasets import TUDataset
from torch_geometric.data.data import Data,DataEdgeAttr,DataTensorAttr
from torch_geometric.data.storage import GlobalStorage
from torch_geometric.loader import DataLoader
from torch_geometric.nn import GINConv,GCNConv,SAGEConv,global_add_pool,global_mean_pool
from ogb.graphproppred import PygGraphPropPredDataset,Evaluator
from ogb.graphproppred.mol_encoder import AtomEncoder
from sklearn.model_selection import StratifiedKFold

parser=argparse.ArgumentParser()
parser.add_argument('--root',default='dataset');parser.add_argument('--dataset',choices=['MUTAG','PROTEINS','ogbg-molhiv'],default='MUTAG')
parser.add_argument('--model',choices=['GIN','GCN','SAGE','DeepSets'],default='GIN')
parser.add_argument('--epochs',type=int,default=1);parser.add_argument('--repetitions',type=int,default=10)
args=parser.parse_args(); torch.set_num_threads(2)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
with torch.serialization.safe_globals([Data,DataEdgeAttr,DataTensorAttr,GlobalStorage]):
    dataset=PygGraphPropPredDataset(name=args.dataset,root=args.root) if args.dataset.startswith('ogbg') else TUDataset(args.root,args.dataset)
is_ogb=args.dataset.startswith('ogbg'); y=np.array([int(dataset[i].y.item()) for i in range(len(dataset))])

class Model(nn.Module):
    def __init__(self):
        super().__init__();d=32
        self.encoder=AtomEncoder(d) if is_ogb else nn.Linear(dataset.num_features,d)
        if args.model=='GIN': self.layers=nn.ModuleList([GINConv(nn.Sequential(nn.Linear(d,d),nn.ReLU(),nn.Linear(d,d)),train_eps=True) for _ in range(2)])
        elif args.model=='GCN': self.layers=nn.ModuleList([GCNConv(d,d) for _ in range(2)])
        elif args.model=='SAGE': self.layers=nn.ModuleList([SAGEConv(d,d) for _ in range(2)])
        else: self.layers=nn.ModuleList([nn.Linear(d,d) for _ in range(2)])
        self.head=nn.Linear(d,1 if is_ogb else dataset.num_classes)
    def forward(self,batch):
        x=self.encoder(batch.x if is_ogb else batch.x.float())
        for layer in self.layers:
            x=F.relu(layer(x) if args.model=='DeepSets' else layer(x,batch.edge_index))
        x=global_add_pool(x,batch.batch) if args.model=='GIN' else global_mean_pool(x,batch.batch)
        return self.head(x)

def fit(indices,lr,seed):
    torch.manual_seed(seed)
    loader=DataLoader(dataset[torch.as_tensor(indices)],batch_size=64,shuffle=True,generator=torch.Generator().manual_seed(seed))
    model=Model().to(device);opt=torch.optim.Adam(model.parameters(),lr=lr)
    for _ in range(args.epochs):
        model.train()
        for batch in loader:
            batch=batch.to(device);opt.zero_grad();out=model(batch)
            loss=F.binary_cross_entropy_with_logits(out,batch.y.float().reshape(-1,1)) if is_ogb else F.cross_entropy(out,batch.y.reshape(-1).long())
            loss.backward();opt.step()
    return model

def evaluate(model,indices):
    model.eval();truth=[];pred=[]
    with torch.no_grad():
        for batch in DataLoader(dataset[torch.as_tensor(indices)],batch_size=128,shuffle=False):
            batch=batch.to(device);truth.append(batch.y.reshape(-1,1).cpu());pred.append(model(batch).cpu())
    truth=torch.cat(truth);pred=torch.cat(pred)
    if is_ogb: return Evaluator(name=args.dataset).eval({'y_true':truth,'y_pred':pred})['rocauc']
    return float((pred.argmax(1)==truth.reshape(-1)).float().mean())

results=[]; rates=(.001,.01)
if is_ogb:
    split=dataset.get_idx_split();train=split['train'].numpy();valid=split['valid'].numpy();test=split['test'].numpy()
    for rep in range(args.repetitions):
        candidates=[]
        for lr in rates:
            model=fit(train,lr,100+rep); candidates.append((evaluate(model,valid),lr,copy.deepcopy(model.state_dict())))
        val,lr,state=max(candidates,key=lambda a:(a[0],-a[1]));model=Model().to(device);model.load_state_dict(state)
        score=evaluate(model,test);results.append(score)
        print(args.dataset,args.model,'semilla',100+rep,'lr',lr,'val',round(val,5),'test',round(score,5),flush=True)
else:
    outer=StratifiedKFold(10,shuffle=True,random_state=13); allidx=np.arange(len(dataset))
    for fold,(train,test) in enumerate(outer.split(allidx,y),1):
        if fold>args.repetitions: break
        inner=StratifiedKFold(2,shuffle=True,random_state=13+fold);scores={lr:[] for lr in rates}
        for tr,va in inner.split(train,y[train]):
            for lr in rates:
                model=fit(train[tr],lr,100+fold);scores[lr].append(evaluate(model,train[va]))
        lr=max(rates,key=lambda k:(np.mean(scores[k]),-k));model=fit(train,lr,100+fold);score=evaluate(model,test);results.append(score)
        print(args.dataset,args.model,'fold',fold,'lr',lr,'test',round(score,5),flush=True)
print('RESUMEN',args.dataset,args.model,'n',len(results),'media',round(float(np.mean(results)),5),'desviación poblacional',round(float(np.std(results)),5),'épocas',args.epochs,'dispositivo',device,flush=True)
