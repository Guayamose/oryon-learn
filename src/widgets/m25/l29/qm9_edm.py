"""Difusión molecular reducida con ruido centrado y desruidor equivariante.

Requiere PyTorch, PyG, RDKit y el conjunto QM9 de PyG. Ejecuta por ejemplo
`python qm9_edm.py --root /ruta/QM9`. Descargará QM9 si no está presente.
Es una versión reducida, no la implementación ni el presupuesto del artículo EDM.
"""
import argparse
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader
from torch_geometric.datasets import QM9
from rdkit import Chem
from rdkit.Chem import rdDetermineBonds

parser=argparse.ArgumentParser()
parser.add_argument('--root',default=str(Path.home()/'.cache'/'oryon'/'datasets'/'QM9'))
parser.add_argument('--checkpoint',default='qm9_edm_reducido.pt')
args=parser.parse_args()
torch.manual_seed(31); np.random.seed(31)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
atoms=[1,6,7,8,9]; T=20; max_atoms=16
betas=torch.linspace(0.0001,0.3,T,device=device)
alphas=1-betas; abar=torch.cumprod(alphas,0)


def center(x,mask):
    m=mask[...,None].to(x.dtype)
    return (x-(x*m).sum(1,keepdim=True)/m.sum(1,keepdim=True).clamp_min(1))*m


def pack(batch):
    xs=torch.zeros(len(batch),max_atoms,3); zs=torch.zeros(len(batch),max_atoms,dtype=torch.long)
    mask=torch.zeros(len(batch),max_atoms,dtype=torch.bool)
    for i,g in enumerate(batch):
        n=len(g.z); xs[i,:n]=g.pos; mask[i,:n]=True
        zs[i,:n]=torch.tensor([atoms.index(int(z)) for z in g.z])
    return xs,zs,mask


def mlp(inp,out): return nn.Sequential(nn.Linear(inp,64),nn.SiLU(),nn.Linear(64,out))


class Denoiser(nn.Module):
    def __init__(self):
        super().__init__(); self.embedding=nn.Embedding(5,32)
        self.input=mlp(33,64)
        self.edge=nn.ModuleList([mlp(129,65) for _ in range(2)])
        self.update=nn.ModuleList([mlp(128,64) for _ in range(2)])
        self.logits=mlp(64,5)

    def forward(self,x,z,t,mask):
        B,N,_=x.shape
        h=self.input(torch.cat((self.embedding(z),t[:,None,None].expand(B,N,1)/T),-1))
        rel=x[:,:,None,:]-x[:,None,:,:]
        d2=(rel*rel).sum(-1,keepdim=True)
        pair=(mask[:,:,None]&mask[:,None,:]&~torch.eye(N,dtype=torch.bool,device=x.device)[None]).to(x.dtype)
        eps=torch.zeros_like(x)
        for edge,update in zip(self.edge,self.update):
            hi=h[:,:,None,:].expand(-1,-1,N,-1); hj=h[:,None,:,:].expand(-1,N,-1,-1)
            msg=edge(torch.cat((hi,hj,d2),-1))*pair[...,None]
            denom=mask.sum(1).clamp_min(2).to(x.dtype)[:,None,None]-1
            eps=eps+(rel*msg[...,:1]).sum(2)/denom
            agg=msg[...,1:].sum(2)/denom
            h=h+update(torch.cat((h,agg),-1))
        return center(eps,mask),self.logits(h)


def train(model,loader):
    optim=torch.optim.Adam(model.parameters(),lr=5e-4)
    for epoch in range(30):
        losses=[]
        for x,z,mask in loader:
            x,z,mask=x.to(device),z.to(device),mask.to(device)
            x=center(x,mask); noise=center(torch.randn_like(x),mask)
            t=torch.randint(T,(len(x),),device=device); a=abar[t,None,None]
            xt=a.sqrt()*x+(1-a).sqrt()*noise
            corrupt=torch.rand(z.shape,device=device)>(a[...,0])
            zt=torch.where(corrupt,torch.randint(5,z.shape,device=device),z)
            pred,logits=model(xt,zt,t,mask)
            loss=((pred-noise).square()*mask[...,None]).sum()/mask.sum()/3
            loss=loss+nn.functional.cross_entropy(logits[mask],z[mask])
            optim.zero_grad();loss.backward();nn.utils.clip_grad_norm_(model.parameters(),10);optim.step()
            losses.append(loss.item())
        if epoch%5==0 or epoch==29: print('época',epoch,'pérdida',float(np.mean(losses)),flush=True)


@torch.no_grad()
def invariance(model,x,z,mask):
    q,_=torch.linalg.qr(torch.randn(3,3,device=device))
    t=torch.full((len(x),),10,device=device,dtype=torch.long)
    p,l=model(x,z,t,mask); p2,l2=model(x@q,z,t,mask)
    y=center(torch.randn_like(x),mask);sigma=0.2
    mean=center(x-0.1*p,mask); mean2=center(x@q-0.1*p2,mask)
    dimension=3*(mask.sum(1)-1)
    constant=dimension*torch.log(torch.tensor(2*torch.pi*sigma**2,device=device))/2
    logp=-((y-mean)**2).sum((1,2))/(2*sigma**2)-constant
    logp2=-((y@q-mean2)**2).sum((1,2))/(2*sigma**2)-constant
    return float((p2-p@q).abs().max()),float((l2-l).abs().max()),float((logp2-logp).abs().max())


@torch.no_grad()
def sample(model,counts):
    B=len(counts); mask=torch.arange(max_atoms,device=device)[None,:]<counts[:,None]
    x=center(torch.randn(B,max_atoms,3,device=device),mask)
    z=torch.randint(5,(B,max_atoms),device=device)
    for t in range(T-1,-1,-1):
        tt=torch.full((B,),t,device=device,dtype=torch.long)
        noise,logits=model(x,z,tt,mask)
        mean=(x-betas[t]/torch.sqrt(1-abar[t])*noise)/torch.sqrt(alphas[t])
        # Varianza posterior DDPM y ruido proyectado al subespacio centrado.
        prev=abar[t-1] if t else torch.tensor(1.,device=device)
        variance=betas[t]*(1-prev)/(1-abar[t])
        x=center(mean+(torch.sqrt(variance)*center(torch.randn_like(x),mask) if t else 0),mask)
        # q(z_{t-1}|z_t,z_0) promediada sobre la predicción categórica de z_0.
        eye=torch.eye(5,device=device)
        qprev=prev*eye+(1-prev)/5
        observed=nn.functional.one_hot(z,5).to(x.dtype)
        likelihood=alphas[t]*observed+betas[t]/5
        denominator=abar[t]*observed+(1-abar[t])/5
        weights=torch.softmax(logits,-1)/denominator.clamp_min(1e-12)
        posterior=(weights@qprev)*likelihood
        posterior=posterior/posterior.sum(-1,keepdim=True).clamp_min(1e-12)
        z=torch.distributions.Categorical(probs=posterior).sample()
    return x.cpu(),z.cpu(),mask.cpu()


def assess(x,z,mask,training_smiles):
    valid=[]; stable=0; atom_total=0
    valence={1:1,6:4,7:3,8:2,9:1}
    for pos,types,m in zip(x,z,mask):
        count=int(m.sum()); mol=Chem.RWMol()
        for atom in types[:count]: mol.AddAtom(Chem.Atom(atoms[int(atom)]))
        conf=Chem.Conformer(count)
        for i,p in enumerate(pos[:count]): conf.SetAtomPosition(i,tuple(float(v) for v in p))
        mol.AddConformer(conf)
        try:
            mol=mol.GetMol();rdDetermineBonds.DetermineBonds(mol,charge=0);Chem.SanitizeMol(mol)
            valid.append(Chem.MolToSmiles(Chem.RemoveHs(mol),canonical=True))
            stable+=sum(int(round(a.GetTotalValence())==valence[a.GetAtomicNum()]) for a in mol.GetAtoms())
        except Exception: pass
        atom_total+=count
    return {'samples':len(x),'valid':len(valid),'validity':len(valid)/len(x),
            'uniqueness_among_valid':len(set(valid))/len(valid) if valid else None,
            'novelty_among_valid':sum(s not in training_smiles for s in valid)/len(valid) if valid else None,
            'stable_atoms_over_all_generated_atoms':stable/atom_total}


def main():
    dataset=QM9(root=args.root)
    offsets=dataset.slices['z']
    eligible=torch.nonzero((offsets[1:]-offsets[:-1])<=max_atoms).flatten().tolist()
    rng=np.random.default_rng(31);rng.shuffle(eligible)
    if len(eligible)<1800: raise ValueError('QM9 no contiene suficientes moléculas elegibles')
    train_idx,test_idx=eligible[:1500],eligible[1500:1800]
    trainset=[dataset[i] for i in train_idx];testset=[dataset[i] for i in test_idx]
    loader=DataLoader(trainset,batch_size=32,shuffle=True,collate_fn=pack)
    model=Denoiser().to(device)
    print('device',device,'train',len(trainset),'test',len(testset),'max átomos',max_atoms,flush=True)
    train(model,loader); model.eval()
    torch.save({'state_dict':model.state_dict(),'seed':31,'steps':T,'max_atoms':max_atoms},args.checkpoint)
    x,z,m=pack(testset[:16]);x,z,m=x.to(device),z.to(device),m.to(device)
    print('errores de equivariancia (ruido, tipos, log densidad de transición)',invariance(model,center(x,m),z,m),flush=True)
    counts=torch.tensor([len(g.z) for g in trainset[:128]],device=device)
    training_smiles=set()
    for g in trainset:
        mol=Chem.MolFromSmiles(g.smiles)
        if mol is not None: training_smiles.add(Chem.MolToSmiles(Chem.RemoveHs(mol),canonical=True))
    result=assess(*sample(model,counts),training_smiles);print('evaluación de muestras',result,flush=True)
    if result['valid']==0: print('Unicidad indefinida: no hubo muestras válidas.',flush=True)


if __name__=='__main__':main()
