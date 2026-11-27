"""Difusión categórica pequeña de grafos QM9 de ocho átomos pesados.

Requiere PyTorch, PyG y RDKit. Guarda una trayectoria válida para el widget,
si encuentra una entre las muestras; registra los fallos si no la encuentra.
No replica DiGress ni su evaluación. Las geometrías y enlaces se descartan.
"""
import argparse,json,os
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch_geometric.datasets import QM9
from rdkit import Chem

parser=argparse.ArgumentParser()
parser.add_argument('--root',default=str(Path.home()/'.cache'/'oryon'/'datasets'/'QM9'))
parser.add_argument('--output',default='discrete_trace.json')
parser.add_argument('--checkpoint',default='discrete_checkpoint.pt')
parser.add_argument('--threads',type=int,default=4)
args=parser.parse_args()
torch.set_num_threads(args.threads)
torch.manual_seed(72);np.random.seed(72)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
symbols=['C','N','O','F'];bond_types=[None,Chem.BondType.SINGLE,Chem.BondType.DOUBLE,Chem.BondType.TRIPLE]
n=8;K=4;T=16
beta=torch.linspace(.01,.3,T,device=device);alpha=1-beta;abar=torch.cumprod(alpha,0)
upper=torch.triu_indices(n,n,1,device=device)

def tensors(dataset):
    pairs=[]
    for g in dataset:
        mol=Chem.MolFromSmiles(g.smiles)
        if mol is None:continue
        mol=Chem.RemoveHs(mol)
        if mol.GetNumAtoms()!=n or any(a.GetSymbol() not in symbols for a in mol.GetAtoms()):continue
        if any(b.GetBondType() not in bond_types[1:] for b in mol.GetBonds()):continue
        z=np.array([symbols.index(a.GetSymbol()) for a in mol.GetAtoms()],np.int64)
        e=np.zeros((n,n),np.int64)
        for b in mol.GetBonds():
            i,j=b.GetBeginAtomIdx(),b.GetEndAtomIdx();e[i,j]=e[j,i]=bond_types.index(b.GetBondType())
        pairs.append((z,e))
    rng=np.random.default_rng(72);rng.shuffle(pairs)
    return torch.tensor(np.stack([x[0] for x in pairs])),torch.tensor(np.stack([x[1] for x in pairs]))

def mlp(i,o):return nn.Sequential(nn.Linear(i,64),nn.SiLU(),nn.Linear(64,o))

class Denoiser(nn.Module):
    def __init__(self):
        super().__init__();self.node=nn.Embedding(K,32);self.edge=nn.Embedding(K,16)
        self.message=mlp(81,32);self.update=mlp(64,32);self.nodes=mlp(32,K);self.edges=mlp(49,K)
    def forward(self,z,e,t):
        B=z.shape[0];h=self.node(z);edge=self.edge(e)
        hi=h[:,:,None,:].expand(-1,-1,n,-1);hj=h[:,None,:,:].expand(-1,n,-1,-1)
        time=t[:,None,None,None].expand(B,n,n,1)/T
        eye=torch.eye(n,device=device)[None,:,:,None]
        msg=self.message(torch.cat((hi,hj,edge,time),-1))*(1-eye)
        h=h+self.update(torch.cat((h,msg.sum(2)/(n-1)),-1))
        hi=h[:,:,None,:].expand(-1,-1,n,-1);hj=h[:,None,:,:].expand(-1,n,-1,-1)
        return self.nodes(h),self.edges(torch.cat((hi+hj,edge,time),-1))

def corrupt(z,e,t):
    a=abar[t]
    zt=torch.where(torch.rand(z.shape,device=device)<a[:,None],z,torch.randint(K,z.shape,device=device))
    bits=e[:,upper[0],upper[1]]
    bits=torch.where(torch.rand(bits.shape,device=device)<a[:,None],bits,torch.randint(K,bits.shape,device=device))
    et=torch.zeros_like(e);et[:,upper[0],upper[1]]=bits;et[:,upper[1],upper[0]]=bits
    return zt,et

def posterior(logits,observed,t):
    prev=abar[t-1] if t else torch.tensor(1.,device=device)
    eye=torch.eye(K,device=device);qprev=prev*eye+(1-prev)/K
    obs=nn.functional.one_hot(observed,K).float()
    weights=torch.softmax(logits,-1)/(abar[t]*obs+(1-abar[t])/K).clamp_min(1e-12)
    p=(weights@qprev)*(alpha[t]*obs+beta[t]/K)
    return p/p.sum(-1,keepdim=True).clamp_min(1e-12)

@torch.no_grad()
def generate(model,B):
    z=torch.randint(K,(B,n),device=device);e=torch.zeros((B,n,n),dtype=torch.long,device=device)
    b=torch.randint(K,(B,len(upper[0])),device=device);e[:,upper[0],upper[1]]=b;e[:,upper[1],upper[0]]=b
    frames=[None]*(T+1)
    frames[T]={'z':z.cpu().tolist(),'e':e.cpu().tolist(),'node_p':torch.full((B,n,K),1/K).tolist(),'edge_p':torch.full((B,len(upper[0]),K),1/K).tolist()}
    for t in range(T-1,-1,-1):
        logits,links=model(z,e,torch.full((B,),t,device=device,dtype=torch.long))
        pn=posterior(logits,z,t);pe=posterior(links[:,upper[0],upper[1]],e[:,upper[0],upper[1]],t)
        z=torch.distributions.Categorical(probs=pn).sample();b=torch.distributions.Categorical(probs=pe).sample()
        e=torch.zeros_like(e);e[:,upper[0],upper[1]]=b;e[:,upper[1],upper[0]]=b
        frames[t]={'z':z.cpu().tolist(),'e':e.cpu().tolist(),'node_p':pn.cpu().tolist(),'edge_p':pe.cpu().tolist()}
    return frames

def molecule(z,e):
    m=Chem.RWMol()
    for a in z:m.AddAtom(Chem.Atom(symbols[a]))
    for i in range(n):
        for j in range(i+1,n):
            if e[i][j]:m.AddBond(i,j,bond_types[e[i][j]])
    try:
        m=m.GetMol();Chem.SanitizeMol(m)
        if len(Chem.GetMolFrags(m))!=1:return None
        return Chem.MolToSmiles(m,canonical=True)
    except Exception:return None

def main():
    from rdkit import RDLogger
    RDLogger.DisableLog('rdApp.error')
    z,e=tensors(QM9(root=args.root))
    if len(z)<1280:raise ValueError('No hay suficientes moléculas de ocho átomos elegibles')
    print('candidatas',len(z),'entrenamiento',1024,'reservadas',256,flush=True)
    zval,eval=z[1024:1280].to(device),e[1024:1280].to(device)
    z,e=z[:1024].to(device),e[:1024].to(device);model=Denoiser().to(device)
    optimizer=torch.optim.Adam(model.parameters(),lr=.001)
    checkpoint=Path(args.checkpoint);first_epoch=0
    if checkpoint.exists():
        saved=torch.load(checkpoint,map_location=device,weights_only=False)
        model.load_state_dict(saved['model']);optimizer.load_state_dict(saved['optimizer'])
        torch.set_rng_state(saved['rng'].cpu());first_epoch=saved['epoch']+1
        if device.type=='cuda' and saved.get('cuda_rng') is not None:torch.cuda.set_rng_state_all(saved['cuda_rng'])
        print('reanudando desde época',first_epoch,flush=True)
    for epoch in range(first_epoch,30):
        losses=[]
        for ids in torch.randperm(len(z),device=device).split(64):
            t=torch.randint(T,(len(ids),),device=device);zt,et=corrupt(z[ids],e[ids],t)
            zn,en=model(zt,et,t)
            loss=nn.functional.cross_entropy(zn.reshape(-1,K),z[ids].reshape(-1))+nn.functional.cross_entropy(en[:,upper[0],upper[1]].reshape(-1,K),e[ids][:,upper[0],upper[1]].reshape(-1))
            optimizer.zero_grad();loss.backward();optimizer.step();losses.append(loss.item())
        print('época',epoch,'pérdida',float(np.mean(losses)),flush=True)
        temp=checkpoint.with_suffix(checkpoint.suffix+'.tmp')
        with temp.open('wb') as handle:
            torch.save({'model':model.state_dict(),'optimizer':optimizer.state_dict(),'epoch':epoch,'rng':torch.get_rng_state(),
                        'cuda_rng':torch.cuda.get_rng_state_all() if device.type=='cuda' else None},handle)
            handle.flush();os.fsync(handle.fileno())
        os.replace(temp,checkpoint)
    model.eval()
    with torch.no_grad():
        t=torch.randint(T,(len(zval),),device=device);zt,et=corrupt(zval,eval,t)
        zn,en=model(zt,et,t)
        val_loss=nn.functional.cross_entropy(zn.reshape(-1,K),zval.reshape(-1))+nn.functional.cross_entropy(en[:,upper[0],upper[1]].reshape(-1,K),eval[:,upper[0],upper[1]].reshape(-1))
        print('pérdida reservada',val_loss.item(),flush=True)
    valid=[];sample_count=0
    for _ in range(32):
        frames=generate(model,256);sample_count+=256
        valid=[(i,molecule(frames[0]['z'][i],frames[0]['e'][i])) for i in range(256)]
        valid=[(i,s) for i,s in valid if s is not None]
        if valid:break
    print('muestras válidas conectadas',len(valid),'en el último lote; evaluadas',sample_count,flush=True)
    if not valid:raise RuntimeError('Ninguna muestra válida conectada; no se guarda una trayectoria seleccionada')
    i,smiles=valid[0]
    out={'source':'QM9 de PyG; ocho átomos pesados','seed':72,'smiles':smiles,'valid_last_batch':len(valid),'samples_checked':sample_count,'symbols':symbols,
         'bonds':['ausente','simple','doble','triple'],'pairs':upper.T.cpu().tolist(),
         'frames':[{k:v[i] for k,v in frame.items()} for frame in frames]}
    Path(args.output).write_text(json.dumps(out,indent=2),encoding='utf8')
    print('trayectoria guardada',smiles,args.output,flush=True)

if __name__=='__main__':main()
