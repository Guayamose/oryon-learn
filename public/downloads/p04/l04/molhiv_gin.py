"""GIN con enlaces y evaluación scaffold de ogbg-molhiv."""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import numpy as np
import torch
import torch_geometric
from torch import nn
from torch.nn import functional as F
from torch_geometric.data import Data
from torch_geometric.data.data import DataEdgeAttr, DataTensorAttr
from torch_geometric.data.storage import GlobalStorage
from torch_geometric.loader import DataLoader
from torch_geometric.nn import global_add_pool
from ogb.graphproppred import PygGraphPropPredDataset, Evaluator
from ogb.graphproppred.mol_encoder import AtomEncoder, BondEncoder

parser=argparse.ArgumentParser()
parser.add_argument('--root',default=str(Path.home()/'.cache'/'oryon'/'datasets'/'OGB'))
parser.add_argument('--epochs',type=int,default=100)
parser.add_argument('--seeds',type=int,default=5)
parser.add_argument('--batch-size',type=int,default=128)
parser.add_argument('--hidden',type=int,default=128)
parser.add_argument('--patience',type=int,default=20)
parser.add_argument('--threads',type=int,default=4,help='Hilos de CPU; no cambia el protocolo de datos ni el presupuesto')
parser.add_argument('--output',default='molhiv-gin-results.json')
parser.add_argument('--checkpoint',default='molhiv-gin-checkpoint.pt')
parser.add_argument('--resume',action='store_true')
parser.add_argument('--migrate-device',action='store_true',help='Permite continuar en otro dispositivo; RNG CUDA se reinicializa de forma declarada')
args=parser.parse_args()
if min(args.epochs,args.seeds,args.batch_size,args.hidden,args.patience,args.threads)<1: parser.error('Parámetros deben ser positivos')
torch.set_num_threads(args.threads)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
with torch.serialization.safe_globals([Data,DataEdgeAttr,DataTensorAttr,GlobalStorage]):
    dataset=PygGraphPropPredDataset(name='ogbg-molhiv',root=args.root)
    split=dataset.get_idx_split()
evaluator=Evaluator(name='ogbg-molhiv')

class GINLayer(nn.Module):
    def __init__(self,d):
        super().__init__(); self.bond=BondEncoder(d); self.eps=nn.Parameter(torch.zeros(()))
        self.mlp=nn.Sequential(nn.Linear(d,2*d),nn.BatchNorm1d(2*d),nn.ReLU(),nn.Linear(2*d,d))
    def forward(self,x,edge_index,edge_attr):
        src,dst=edge_index
        message=F.relu(x[src]+self.bond(edge_attr))
        agg=x.new_zeros(x.shape); agg.index_add_(0,dst,message)
        return self.mlp((1+self.eps)*x+agg)

class GIN(nn.Module):
    def __init__(self,d):
        super().__init__(); self.atom=AtomEncoder(d)
        self.layers=nn.ModuleList(GINLayer(d) for _ in range(5))
        self.norms=nn.ModuleList(nn.BatchNorm1d(d) for _ in range(5))
        self.head=nn.Linear(d,1)
    def forward(self,batch):
        h=self.atom(batch.x)
        for i,(layer,norm) in enumerate(zip(self.layers,self.norms)):
            h=norm(layer(h,batch.edge_index,batch.edge_attr))
            if i<4: h=F.relu(h)
            h=F.dropout(h,p=.5,training=self.training)
        return self.head(global_add_pool(h,batch.batch))

def evaluate(model,loader):
    model.eval(); ys=[]; preds=[]
    with torch.no_grad():
        for batch in loader:
            batch=batch.to(device); ys.append(batch.y.cpu()); preds.append(model(batch).cpu())
    return float(evaluator.eval({'y_true':torch.cat(ys),'y_pred':torch.cat(preds)})['rocauc'])

def graph_with_edges(pairs):
    edge=torch.tensor([(a,b) for u,v in pairs for a,b in ((u,v),(v,u))],dtype=torch.long).T.contiguous()
    return Data(x=torch.zeros((6,9),dtype=torch.long),edge_index=edge,
                edge_attr=torch.zeros((edge.shape[1],3),dtype=torch.long),batch=torch.zeros(6,dtype=torch.long)).to(device)

cycle=graph_with_edges([(0,1),(1,2),(2,3),(3,4),(4,5),(5,0)])
triangles=graph_with_edges([(0,1),(1,2),(2,0),(3,4),(4,5),(5,3)])
valid_loader=DataLoader(dataset[split['valid']],batch_size=args.batch_size,shuffle=False)
test_loader=DataLoader(dataset[split['test']],batch_size=args.batch_size,shuffle=False)
identity=hashlib.sha256()
for file in sorted((Path(args.root)/'ogbg_molhiv'/'raw').glob('*.csv.gz')):
    identity.update(file.name.encode())
    with file.open('rb') as stream: identity.update(hashlib.file_digest(stream,'sha256').digest())
for key in ('train','valid','test'):
    identity.update(key.encode()); identity.update(split[key].numpy().tobytes())
identity=identity.hexdigest()
config={k:getattr(args,k) for k in ('epochs','seeds','batch_size','hidden','patience')}
checkpoint=Path(args.checkpoint)
def save(state):
    checkpoint.parent.mkdir(parents=True,exist_ok=True)
    temp=checkpoint.with_name(checkpoint.name+'.tmp'); torch.save(state,temp); temp.replace(checkpoint)
resume_state=None; results=[]; first_seed=0; migrations=[]
if args.resume:
    resume_state=torch.load(checkpoint,map_location=device,weights_only=True)
    if resume_state['identity']!=identity or resume_state['config']!=config or resume_state['torch']!=str(torch.__version__):
        raise ValueError('El checkpoint no coincide con datos, configuración o versión de PyTorch')
    if resume_state['device']!=str(device) and not args.migrate_device:
        raise ValueError('Cambio de dispositivo: pasa --migrate-device para declarar la discontinuidad de RNG')
    migrations=list(resume_state.get('migrations',[]))
    if resume_state['device']!=str(device):
        migrations.append({'from':resume_state['device'],'to':str(device),'seed':resume_state['seed'],'epoch':resume_state['epoch'],
                           'rng_policy':'CPU y cargador conservados; CUDA reinicializado si procede; no equivale bit a bit'})
    results=resume_state['results']; first_seed=resume_state['seed']
for seed in range(first_seed,args.seeds):
    torch.manual_seed(seed); torch.cuda.manual_seed_all(seed)
    gen=torch.Generator().manual_seed(seed)
    train_loader=DataLoader(dataset[split['train']],batch_size=args.batch_size,shuffle=True,generator=gen)
    model=GIN(args.hidden).to(device); opt=torch.optim.Adam(model.parameters(),lr=.001)
    best=-1.; best_epoch=0; stale=0; state=None; first_epoch=1
    if resume_state is not None and resume_state['seed']==seed and resume_state['model'] is not None:
        model.load_state_dict(resume_state['model']); opt.load_state_dict(resume_state['optimizer'])
        best=resume_state['best']; best_epoch=resume_state['best_epoch']; state=resume_state['best_model']; stale=resume_state['stale']; first_epoch=resume_state['epoch']+1
        torch.set_rng_state(resume_state['rng_cpu'].cpu()); gen.set_state(resume_state['loader_rng'].cpu())
        if device.type=='cuda':
            if resume_state['device']==str(device) and resume_state['rng_cuda'] is not None:
                torch.cuda.set_rng_state_all([v.cpu() for v in resume_state['rng_cuda']])
            else:
                # No existe una traducción de secuencia entre generadores CPU y CUDA.
                torch.cuda.manual_seed_all(1000003*seed+resume_state['epoch'])
                print('migración de dispositivo: RNG CUDA reinicializado; continuidad no bit a bit',flush=True)
    for epoch in range(first_epoch,args.epochs+1):
        if stale>=args.patience: break
        model.train(); total=0.; count=0
        for batch in train_loader:
            batch=batch.to(device); opt.zero_grad(); logits=model(batch); mask=torch.isfinite(batch.y)
            loss=F.binary_cross_entropy_with_logits(logits[mask],batch.y[mask].float()); loss.backward(); opt.step()
            total+=float(loss.detach())*batch.num_graphs; count+=batch.num_graphs
        val=evaluate(model,valid_loader)
        if val>best: best=val; best_epoch=epoch; state=copy.deepcopy(model.state_dict()); stale=0
        else: stale+=1
        print('seed',seed,'epoch',epoch,'loss',round(total/count,5),'valid_auc',round(val,5),flush=True)
        save({'identity':identity,'config':config,'torch':str(torch.__version__),'device':str(device),'seed':seed,'epoch':epoch,
              'model':model.state_dict(),'optimizer':opt.state_dict(),'best':best,'best_epoch':best_epoch,
              'best_model':state,'stale':stale,'results':results,'migrations':migrations,'rng_cpu':torch.get_rng_state(),
              'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None,'loader_rng':gen.get_state()})
        if stale>=args.patience: break
    model.load_state_dict(state); model.eval()
    test=evaluate(model,test_loader)
    with torch.no_grad(): delta=float((model(cycle)-model(triangles)).abs().max())
    result={'seed':seed,'best_epoch':best_epoch,'valid_auc':best,'test_auc':test,'wl_pair_delta':delta}
    results.append(result); print(json.dumps(result),flush=True)
    Path(args.output).write_text(json.dumps({'results':results},indent=2),encoding='utf-8')
    save({'identity':identity,'config':config,'torch':str(torch.__version__),'device':str(device),'seed':seed+1,'epoch':0,
          'model':None,'optimizer':None,'best':None,'best_epoch':0,'best_model':None,'stale':0,
          'results':results,'migrations':migrations,'rng_cpu':torch.get_rng_state(),'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None,
          'loader_rng':None})
    resume_state=None
summary={'device':str(device),'torch':str(torch.__version__),'pyg':str(torch_geometric.__version__),'data_split_sha256':identity,'epochs_max':args.epochs,'patience':args.patience,
         'hidden':args.hidden,'batch_size':args.batch_size,'threads_last_run':args.threads,'dataset_graphs':len(dataset),'migrations':migrations,
         'split_sizes':{k:len(split[k]) for k in ('train','valid','test')},'results':results,
         'mean_test_auc':float(np.mean([r['test_auc'] for r in results])),
         'sd_test_auc':float(np.std([r['test_auc'] for r in results],ddof=1)) if len(results)>1 else None}
Path(args.output).write_text(json.dumps(summary,indent=2),encoding='utf-8')
print(json.dumps(summary,indent=2),flush=True)
