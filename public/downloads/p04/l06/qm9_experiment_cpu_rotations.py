"""EGNN, baselines y SchNet en QM9 con partición y unidades explícitas."""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torch_geometric.datasets import QM9
from torch_geometric.loader import DataLoader
from torch_geometric.nn import global_mean_pool, SchNet

parser=argparse.ArgumentParser()
parser.add_argument('--root',default=str(Path.home()/'.cache'/'oryon'/'datasets'/'QM9'))
parser.add_argument('--model',choices=['egnn','nograph','naive','naive_aug','schnet'],default='egnn')
parser.add_argument('--epochs',type=int,default=100)
parser.add_argument('--batch-size',type=int,default=64)
parser.add_argument('--hidden',type=int,default=64)
parser.add_argument('--patience',type=int,default=20)
parser.add_argument('--seed',type=int,default=0)
parser.add_argument('--output',default='qm9-results.json')
parser.add_argument('--checkpoint',default='qm9-best.pt')
parser.add_argument('--resume',action='store_true')
parser.add_argument('--test-only',action='store_true',help='Solo prueba 100 transformaciones; no entrena')
parser.add_argument('--device',choices=['auto','cpu','cuda'],default='auto')
parser.add_argument('--threads',type=int,default=4)
args=parser.parse_args()
if min(args.epochs,args.batch_size,args.hidden,args.patience,args.threads)<1: parser.error('Parámetros deben ser positivos')
torch.set_num_threads(args.threads); torch.manual_seed(args.seed); torch.cuda.manual_seed_all(args.seed)
device=torch.device(('cuda' if torch.cuda.is_available() else 'cpu') if args.device=='auto' else args.device)
if device.type=='cuda' and not torch.cuda.is_available(): parser.error('CUDA no está disponible')
dataset=QM9(args.root)
if len(dataset)<118001: raise ValueError('Se requiere el conjunto QM9 completo procesado')
order=torch.randperm(len(dataset),generator=torch.Generator().manual_seed(14))
train_idx,valid_idx,test_idx=order[:100000],order[100000:118000],order[118000:]
target=dataset.y[:,2].float(); mean=target[train_idx].mean(); std=target[train_idx].std().clamp_min(1e-12)
print('dataset',len(dataset),'train/valid/test',len(train_idx),len(valid_idx),len(test_idx),'HOMO eV media/desv',float(mean),float(std),flush=True)

def all_edges(batch):
    same=batch[:,None]==batch[None,:]
    same.fill_diagonal_(False)
    dst,src=same.nonzero(as_tuple=True)
    return torch.stack((src,dst))

class Layer(nn.Module):
    def __init__(self,d,coordinate=True):
        super().__init__()
        self.edge=nn.Sequential(nn.Linear(2*d+1,d),nn.SiLU(),nn.Linear(d,d),nn.SiLU())
        self.coord=nn.Linear(d,1,bias=False) if coordinate else None
        self.node=nn.Sequential(nn.Linear(2*d,d),nn.SiLU(),nn.Linear(d,d))
    def forward(self,h,pos,edge,geometry):
        src,dst=edge; diff=pos[dst]-pos[src]
        dist=(diff*diff).sum(-1,keepdim=True) if geometry else torch.zeros((len(src),1),device=h.device,dtype=h.dtype)
        msg=self.edge(torch.cat((h[dst],h[src],dist),dim=-1))
        degree=torch.bincount(dst,minlength=len(h)).clamp_min(1).to(h.dtype)[:,None]
        if not geometry and self.coord is not None: msg=msg*(1+torch.sigmoid(self.coord(msg)))
        agg=h.new_zeros(h.shape); agg.index_add_(0,dst,msg); agg=agg/degree
        if geometry and self.coord is not None:
            move=pos.new_zeros(pos.shape); move.index_add_(0,dst,diff*torch.tanh(self.coord(msg)))
            pos=pos+move/degree
        return h+self.node(torch.cat((h,agg),dim=-1)),pos

class Model(nn.Module):
    def __init__(self,d,kind):
        super().__init__(); self.kind=kind; self.atom=nn.Embedding(10,d)
        self.layers=nn.ModuleList(Layer(d,coordinate=i<2) for i in range(3))
        if kind in ('naive','naive_aug'): self.xyz=nn.Linear(3,d,bias=False)
        self.head=nn.Sequential(nn.Linear(d,d),nn.SiLU(),nn.Linear(d,1))
    def node_states(self,z,pos,batch,augment=False):
        edge=all_edges(batch); h=self.atom(z)
        if self.kind in ('naive','naive_aug'):
            centered=pos-global_mean_pool(pos,batch)[batch]
            if augment:
                q,_=torch.linalg.qr(torch.randn((int(batch.max())+1,3,3),device='cpu'))
                q[:,:,0]*=torch.linalg.det(q)[:,None]
                q=q.to(pos.device)
                centered=torch.bmm(centered[:,None,:],q[batch]).squeeze(1)
            h=h+self.xyz(centered)
        for layer in self.layers: h,pos=layer(h,pos,edge,self.kind=='egnn')
        return h,pos
    def forward(self,z,pos,batch):
        h,_=self.node_states(z,pos,batch,self.training and self.kind=='naive_aug')
        return self.head(global_mean_pool(h,batch)).flatten()

class FullInteraction(nn.Module):
    def forward(self,pos,batch):
        edge=all_edges(batch); src,dst=edge
        return edge,(pos[src]-pos[dst]).norm(dim=-1)

if args.model=='schnet':
    model=SchNet(hidden_channels=args.hidden,num_filters=args.hidden,num_interactions=3,
                 num_gaussians=50,cutoff=10.,interaction_graph=FullInteraction()).to(device)
else: model=Model(args.hidden,args.model).to(device)
print('modelo',args.model,'parámetros',sum(p.numel() for p in model.parameters()),'dispositivo',device,flush=True)

def equivariance_test(test_model):
    test_model.eval()
    molecule=dataset[0].to(device); z=molecule.z; pos=molecule.pos; batch=torch.zeros(len(z),dtype=torch.long,device=device)
    with torch.no_grad():
        h0,p0=test_model.node_states(z,pos,batch); scalar0=test_model(z,pos,batch); max_h=0.; max_p=0.; max_scalar=0.
        for k in range(100):
            q,_=torch.linalg.qr(torch.randn(3,3,device=device))
            if (torch.linalg.det(q)<0) != bool(k%2): q[:,0]*=-1
            shift=torch.randn(3,device=device)
            perm=torch.randperm(len(z),device=device)
            h,p=test_model.node_states(z[perm],pos[perm]@q.T+shift,batch)
            max_h=max(max_h,float((h-h0[perm]).abs().max()))
            max_p=max(max_p,float((p-(p0[perm]@q.T+shift)).abs().max()))
            value=test_model(z[perm],pos[perm]@q.T+shift,batch)
            max_scalar=max(max_scalar,float((value-scalar0).abs().max()))
    print('100 transformaciones: error características',max_h,'coordenadas',max_p,'escalar',max_scalar,flush=True)
    assert max_h<1e-5 and max_p<1e-5 and max_scalar<1e-5
    return {'transformations':100,'reflections':50,'max_feature_error':max_h,
            'max_coordinate_error':max_p,'max_scalar_error':max_scalar}
initial_egnn_symmetry=equivariance_test(model if args.model=='egnn' else Model(args.hidden,'egnn').to(device))
if args.test_only: raise SystemExit(0)

gen=torch.Generator().manual_seed(args.seed)
train_loader=DataLoader(dataset[train_idx],batch_size=args.batch_size,shuffle=True,generator=gen,num_workers=0)
valid_loader=DataLoader(dataset[valid_idx],batch_size=args.batch_size,shuffle=False,num_workers=0)
test_loader=DataLoader(dataset[test_idx],batch_size=args.batch_size,shuffle=False,num_workers=0)
mean=mean.to(device); std=std.to(device)
def predict(batch):
    out=model(batch.z,batch.pos,batch.batch)
    return out.view(-1)
def mae(loader):
    model.eval(); err=0.; count=0
    with torch.no_grad():
        for batch in loader:
            batch=batch.to(device); out=predict(batch)*std+mean
            err+=float((out-batch.y[:,2]).abs().sum()); count+=batch.num_graphs
    return err/count

identity=hashlib.sha256()
for file in sorted(Path(dataset.processed_dir).glob('*.pt')):
    identity.update(file.name.encode())
    with file.open('rb') as stream: identity.update(hashlib.file_digest(stream,'sha256').digest())
for indices in (train_idx,valid_idx,test_idx): identity.update(indices.numpy().tobytes())
identity=identity.hexdigest()
config={k:getattr(args,k) for k in ('model','epochs','batch_size','hidden','patience','seed','threads')}
script_sha256=hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
opt=torch.optim.Adam(model.parameters(),lr=.001); best=float('inf'); best_epoch=0; state=None; stale=0; first_epoch=1
if args.resume:
    saved=torch.load(args.checkpoint,map_location=device,weights_only=True)
    if saved['identity']!=identity or saved['config']!=config or saved['torch']!=str(torch.__version__) or saved['device']!=str(device) or saved.get('script_sha256')!=script_sha256:
        raise ValueError('El checkpoint no coincide con datos, código, configuración, dispositivo o versión')
    model.load_state_dict(saved['model']); opt.load_state_dict(saved['optimizer'])
    best=saved['best']; best_epoch=saved['best_epoch']; state=saved['best_model']; stale=saved['stale']; first_epoch=saved['epoch']+1
    torch.set_rng_state(saved['rng_cpu'].cpu()); gen.set_state(saved['loader_rng'].cpu())
    if device.type=='cuda':
        if saved['rng_cuda'] is None: raise ValueError('El checkpoint no tiene RNG CUDA')
        torch.cuda.set_rng_state_all([v.cpu() for v in saved['rng_cuda']])
for epoch in range(first_epoch,args.epochs+1):
    if stale>=args.patience: break
    model.train(); loss_sum=0.; count=0
    for batch in train_loader:
        batch=batch.to(device); opt.zero_grad(); out=predict(batch)
        y=(batch.y[:,2]-mean)/std; loss=F.mse_loss(out,y); loss.backward(); opt.step()
        loss_sum+=float(loss.detach())*batch.num_graphs; count+=batch.num_graphs
    val=mae(valid_loader)
    print('época',epoch,'pérdida normalizada',round(loss_sum/count,5),'val MAE eV',round(val,6),flush=True)
    if val<best:
        best=val; best_epoch=epoch; state=copy.deepcopy(model.state_dict()); stale=0
    else: stale+=1
    checkpoint=Path(args.checkpoint); checkpoint.parent.mkdir(parents=True,exist_ok=True)
    tmp=checkpoint.with_name(checkpoint.name+'.tmp')
    torch.save({'identity':identity,'script_sha256':script_sha256,'config':config,'torch':str(torch.__version__),'device':str(device),'epoch':epoch,
                'model':model.state_dict(),'optimizer':opt.state_dict(),'best':best,'best_epoch':best_epoch,
                'best_model':state,'stale':stale,'rng_cpu':torch.get_rng_state(),'loader_rng':gen.get_state(),
                'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None},tmp)
    tmp.replace(checkpoint)
    if stale>=args.patience: break
model.load_state_dict(state); test=mae(test_loader)
trained_egnn_symmetry=equivariance_test(model) if args.model=='egnn' else None
result={'model':args.model,'device':str(device),'threads':args.threads,'script_sha256':script_sha256,'torch':torch.__version__,'parameters':sum(p.numel() for p in model.parameters()),
        'train':len(train_idx),'valid':len(valid_idx),'test':len(test_idx),'target':'HOMO eV',
        'target_mean':float(mean),'target_std':float(std),'best_epoch':best_epoch,'valid_mae_eV':best,'test_mae_eV':test,
        'epochs_max':args.epochs,'batch_size':args.batch_size,'hidden':args.hidden,'seed':args.seed,
        'initial_egnn_symmetry':initial_egnn_symmetry,'trained_egnn_symmetry':trained_egnn_symmetry}
Path(args.output).write_text(json.dumps(result,indent=2),encoding='utf-8'); print(json.dumps(result,indent=2),flush=True)
