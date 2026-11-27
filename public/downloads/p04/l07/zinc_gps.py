"""GIN y GPS con PE, presupuesto similar, ablaciones y cuatro semillas en ZINC."""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from scipy import stats
from torch_geometric.datasets import ZINC
from torch_geometric.loader import DataLoader
from torch_geometric.nn import global_add_pool
from torch_geometric.utils import to_dense_batch

parser=argparse.ArgumentParser()
parser.add_argument('--root',default=str(Path.home()/'.cache'/'oryon'/'datasets'/'ZINC'))
parser.add_argument('--pe-cache',default=str(Path.home()/'.cache'/'oryon'/'datasets'/'zinc_pe_v2.pt'))
parser.add_argument('--epochs',type=int,default=100)
parser.add_argument('--patience',type=int,default=25)
parser.add_argument('--seeds',type=int,default=4)
parser.add_argument('--batch-size',type=int,default=64)
parser.add_argument('--budget',type=int,default=120000)
parser.add_argument('--variants',default='gin,gin_pe,gps,global_pe,gps_no_pe')
parser.add_argument('--output',default='zinc-results.json')
parser.add_argument('--checkpoint',default='zinc-checkpoint.pt')
parser.add_argument('--resume',action='store_true')
parser.add_argument('--device',choices=['auto','cpu','cuda'],default='auto')
parser.add_argument('--threads',type=int,default=4)
args=parser.parse_args(); variants=args.variants.split(',')
allowed={'gin','gin_pe','gps','global_pe','gps_no_pe'}
if not set(variants)<=allowed or min(args.epochs,args.patience,args.seeds,args.batch_size,args.budget,args.threads)<1: parser.error('Configuración no válida')
torch.set_num_threads(args.threads); device=torch.device(('cuda' if torch.cuda.is_available() else 'cpu') if args.device=='auto' else args.device)
if device.type=='cuda' and not torch.cuda.is_available(): parser.error('CUDA no está disponible')
datasets=[ZINC(root=args.root,subset=True,split=s) for s in ('train','val','test')]
graphs=[[d for d in ds] for ds in datasets]
print('splits',*[len(g) for g in graphs],flush=True)

def fingerprint():
    digest=hashlib.sha256()
    files=[Path(datasets[0].processed_dir)/f'{split}.pt' for split in ('train','val','test')]
    if not all(file.is_file() for file in files): raise FileNotFoundError('Faltan archivos procesados ZINC')
    for file in files:
        digest.update(file.name.encode())
        with file.open('rb') as f:
            for block in iter(lambda:f.read(1<<20),b''): digest.update(block)
    return digest.hexdigest()

def pe(graph,k=4):
    n=graph.num_nodes; A=np.zeros((n,n),dtype=np.float64); e=graph.edge_index.numpy()
    A[e[1],e[0]]=1.; degree=A.sum(1)
    L=np.diag(degree)-A
    eigenvalues,eigenvectors=np.linalg.eigh(L)
    lap=np.zeros((n,k),dtype=np.float32)
    count=min(k,max(n-1,0)); lap[:,:count]=eigenvectors[:,1:1+count]
    P=A/np.maximum(degree[:,None],1); power=np.eye(n); rw=[]
    for _ in range(k): power=power@P; rw.append(np.diag(power))
    return torch.tensor(lap),torch.tensor(np.stack(rw,axis=1),dtype=torch.float32)

cache=Path(args.pe_cache); signature=fingerprint()
if cache.exists():
    saved=torch.load(cache,map_location='cpu',weights_only=True)
    if saved['fingerprint']!=signature: raise ValueError('La caché PE no corresponde a los archivos procesados')
    pe_sets=saved['pe']
else:
    pe_sets=[[pe(g) for g in group] for group in graphs]
    cache.parent.mkdir(parents=True,exist_ok=True)
    torch.save({'fingerprint':signature,'pe':pe_sets},cache)
for group,values in zip(graphs,pe_sets):
    if len(group)!=len(values): raise ValueError('Tamaño de caché incompatible')
    for graph,(lap,rw) in zip(group,values): graph.lap=lap; graph.rw=rw

class Local(nn.Module):
    def __init__(self,d):
        super().__init__(); self.bond=nn.Embedding(4,d); self.eps=nn.Parameter(torch.zeros(()))
        self.mlp=nn.Sequential(nn.Linear(d,2*d),nn.ReLU(),nn.Linear(2*d,d))
    def forward(self,h,edge,edge_attr):
        src,dst=edge; msg=F.relu(h[src]+self.bond(edge_attr.view(-1).long()))
        agg=h.new_zeros(h.shape); agg.index_add_(0,dst,msg)
        return self.mlp((1+self.eps)*h+agg)

class Block(nn.Module):
    def __init__(self,d,local,global_attention):
        super().__init__(); self.local=Local(d) if local else None
        self.attn=nn.MultiheadAttention(d,4,batch_first=True) if global_attention else None
        self.norm1=nn.LayerNorm(d); self.norm2=nn.LayerNorm(d)
        self.ff=nn.Sequential(nn.Linear(d,2*d),nn.ReLU(),nn.Linear(2*d,d))
    def forward(self,h,batch):
        out=torch.zeros_like(h)
        if self.local is not None: out=out+self.local(h,batch.edge_index,batch.edge_attr)
        if self.attn is not None:
            dense,mask=to_dense_batch(h,batch.batch)
            z,_=self.attn(dense,dense,dense,key_padding_mask=~mask,need_weights=False)
            out=out+z[mask]
        h=self.norm1(h+out)
        return self.norm2(h+self.ff(h))

class Model(nn.Module):
    def __init__(self,d,variant):
        super().__init__(); self.variant=variant
        self.atom=nn.Embedding(28,d)
        self.pe=nn.Linear(8,d,bias=False) if variant in ('gin_pe','gps','global_pe') else None
        local=variant!='global_pe'; global_attention=variant in ('gps','global_pe','gps_no_pe')
        self.blocks=nn.ModuleList(Block(d,local,global_attention) for _ in range(3))
        self.head=nn.Sequential(nn.Linear(d,d),nn.ReLU(),nn.Linear(d,1))
    def forward(self,batch):
        h=self.atom(batch.x.view(-1).long())
        if self.pe is not None:
            lap=batch.lap
            if self.training:
                signs=torch.randint(0,2,(batch.num_graphs,lap.shape[1]),device=h.device)*2-1
                lap=lap*signs[batch.batch]
            h=h+self.pe(torch.cat((lap,batch.rw),dim=-1))
        for block in self.blocks: h=block(h,batch)
        return self.head(global_add_pool(h,batch.batch)).view(-1)

def count(model): return sum(p.numel() for p in model.parameters())
def choose_width(variant):
    choices=[(abs(count(Model(d,variant))-args.budget),d) for d in range(16,257,4)]
    diff,d=min(choices)
    if diff/args.budget>.05: raise ValueError(f'No hay anchura dentro del 5 % para {variant}')
    return d

widths={variant:choose_width(variant) for variant in variants}
print('presupuesto',args.budget,'anchuras',widths,'parámetros',{v:count(Model(widths[v],v)) for v in variants},flush=True)
valid_loader=DataLoader(graphs[1],batch_size=args.batch_size,shuffle=False)
test_loader=DataLoader(graphs[2],batch_size=args.batch_size,shuffle=False)
def mae(model,loader):
    model.eval(); error=0.; count_graphs=0
    with torch.no_grad():
        for batch in loader:
            batch=batch.to(device); pred=model(batch); error+=float((pred-batch.y.view(-1)).abs().sum()); count_graphs+=batch.num_graphs
    return error/count_graphs

config={k:getattr(args,k) for k in ('epochs','patience','seeds','batch_size','budget','variants','threads')}
checkpoint=Path(args.checkpoint)
def save(state):
    checkpoint.parent.mkdir(parents=True,exist_ok=True)
    tmp=checkpoint.with_name(checkpoint.name+'.tmp'); torch.save(state,tmp); tmp.replace(checkpoint)
results={v:[] for v in variants}; resume_state=None; first_variant=0; first_seed=0
if args.resume:
    resume_state=torch.load(checkpoint,map_location=device,weights_only=True)
    if resume_state['fingerprint']!=signature or resume_state['config']!=config or resume_state['torch']!=str(torch.__version__) or resume_state['device']!=str(device):
        raise ValueError('El checkpoint no coincide con datos, configuración, dispositivo o versión')
    results=resume_state['results']; first_variant=resume_state['variant_index']; first_seed=resume_state['seed']
for variant_index in range(first_variant,len(variants)):
    variant=variants[variant_index]
    for seed in range(first_seed if variant_index==first_variant else 0,args.seeds):
        torch.manual_seed(seed); torch.cuda.manual_seed_all(seed)
        gen=torch.Generator().manual_seed(seed)
        loader=DataLoader(graphs[0],batch_size=args.batch_size,shuffle=True,generator=gen)
        model=Model(widths[variant],variant).to(device); opt=torch.optim.Adam(model.parameters(),lr=.001)
        best=float('inf'); best_epoch=0; stale=0; state=None; first_epoch=1
        if resume_state is not None and resume_state['variant_index']==variant_index and resume_state['seed']==seed and resume_state['model'] is not None:
            model.load_state_dict(resume_state['model']); opt.load_state_dict(resume_state['optimizer'])
            best=resume_state['best']; best_epoch=resume_state['best_epoch']; state=resume_state['best_model']; stale=resume_state['stale']; first_epoch=resume_state['epoch']+1
            torch.set_rng_state(resume_state['rng_cpu'].cpu()); gen.set_state(resume_state['loader_rng'].cpu())
            if device.type=='cuda':
                if resume_state['rng_cuda'] is None: raise ValueError('El checkpoint no tiene RNG CUDA')
                torch.cuda.set_rng_state_all([v.cpu() for v in resume_state['rng_cuda']])
        for epoch in range(first_epoch,args.epochs+1):
            if stale>=args.patience: break
            model.train()
            for batch in loader:
                batch=batch.to(device); opt.zero_grad(); pred=model(batch)
                loss=F.l1_loss(pred,batch.y.view(-1)); loss.backward(); opt.step()
            val=mae(model,valid_loader)
            if val<best: best=val; best_epoch=epoch; state=copy.deepcopy(model.state_dict()); stale=0
            else: stale+=1
            print(variant,'seed',seed,'epoch',epoch,'valid MAE',round(val,6),flush=True)
            save({'fingerprint':signature,'config':config,'torch':str(torch.__version__),'device':str(device),
                  'variant_index':variant_index,'seed':seed,'epoch':epoch,'model':model.state_dict(),'optimizer':opt.state_dict(),
                  'best':best,'best_epoch':best_epoch,'best_model':state,'stale':stale,'results':results,
                  'rng_cpu':torch.get_rng_state(),'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None,'loader_rng':gen.get_state()})
            if stale>=args.patience: break
        model.load_state_dict(state); test=mae(model,test_loader)
        row={'seed':seed,'best_epoch':best_epoch,'valid_mae':best,'test_mae':test,'parameters':count(model),'width':widths[variant]}
        results[variant].append(row); print(variant,json.dumps(row),flush=True)
        Path(args.output).write_text(json.dumps({'status':'in_progress','results':results},indent=2),encoding='utf-8')
        next_variant=variant_index+(seed+1==args.seeds); next_seed=0 if seed+1==args.seeds else seed+1
        save({'fingerprint':signature,'config':config,'torch':str(torch.__version__),'device':str(device),
              'variant_index':next_variant,'seed':next_seed,'epoch':0,'model':None,'optimizer':None,
              'best':None,'best_epoch':0,'best_model':None,'stale':0,'results':results,
              'rng_cpu':torch.get_rng_state(),'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None,'loader_rng':None})
        resume_state=None

summary={v:{'mean':float(np.mean([r['test_mae'] for r in rows])),
            'sd':float(np.std([r['test_mae'] for r in rows],ddof=1)) if len(rows)>1 else None}
         for v,rows in results.items()}
comparisons=[]
if 'gps' in results and args.seeds>=2:
    gps=np.array([r['test_mae'] for r in results['gps']])
    for v in ('gin','gin_pe','global_pe','gps_no_pe'):
        if v not in results: continue
        other=np.array([r['test_mae'] for r in results[v]]); difference=gps-other
        spread=float(np.std(difference,ddof=1))
        if spread==0.:
            comparisons.append({'comparison':'gps - '+v,'mean_difference':float(difference.mean()),
                                'ci95':None,'p_raw':None,'p_holm':None,'significant_005':None,
                                'note':'Diferencias idénticas: prueba t degenerada, sin inferencia declarada'})
        else:
            test=stats.ttest_rel(gps,other); half=stats.t.ppf(.975,args.seeds-1)*stats.sem(difference)
            comparisons.append({'comparison':'gps - '+v,'mean_difference':float(difference.mean()),
                                'ci95':[float(difference.mean()-half),float(difference.mean()+half)],'p_raw':float(test.pvalue)})
    order=sorted((i for i in range(len(comparisons)) if comparisons[i]['p_raw'] is not None),key=lambda i:comparisons[i]['p_raw'])
    last=0.
    for rank,i in enumerate(order):
        last=max(last,min(1.,comparisons[i]['p_raw']*(len(comparisons)-rank)))
        comparisons[i]['p_holm']=last; comparisons[i]['significant_005']=last<.05
output={'device':str(device),'threads':args.threads,'torch':torch.__version__,'fingerprint':signature,'epochs_max':args.epochs,
        'patience':args.patience,'seed_count':args.seeds,'budget':args.budget,'results':results,'summary':summary,'comparisons':comparisons}
Path(args.output).write_text(json.dumps(output,indent=2),encoding='utf-8');print(json.dumps(output,indent=2),flush=True)
