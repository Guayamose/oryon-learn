"""Comparación reproducible de potenciales invariantes y equivariantes en rMD17.

La arquitectura vectorial implementa una variante didáctica de PaiNN; no reproduce
los hiperparámetros del artículo. Requiere torch y numpy. Los archivos oficiales
del primer autor se descargan y comprueban por SHA256 cuando no existen.
"""
import argparse
import hashlib
import json
import time
import sys
from pathlib import Path
from urllib.request import urlretrieve
import numpy as np
import torch
from torch import nn
try:
    from checkpoint import Checkpoint,gpu_start,gpu_stop,save_json
except ModuleNotFoundError:
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
    from checkpoint import Checkpoint,gpu_start,gpu_stop,save_json

COMMIT='4f6bb0a186822c90d47cd98b7a27991fe0b3173b'
BASE=f'https://raw.githubusercontent.com/andersx/rmd17-npz/{COMMIT}/rmd17-npz/'
HASHES={'train':'d460f0e43a1a9411b55cdcd9cdbeb9466ae62851ac91392516ab88e4ebc68143',
        'test':'a3c3b61e782d01e6dd649a126004903f7873e8e7ee5034135abfdb8873be711d'}

def load_data(root):
    root=Path(root);root.mkdir(parents=True,exist_ok=True); arrays=[]
    for split in ('train','test'):
        name=f'rmd17_aspirin_{split}_01.npz';path=root/name
        if not path.exists(): urlretrieve(BASE+name,path)
        digest=hashlib.sha256(path.read_bytes()).hexdigest()
        if digest!=HASHES[split]: raise ValueError(f'Hash incorrecto: {path}')
        with np.load(path) as f:
            arrays.append({k:np.array(f[k]) for k in ('nuclear_charges','coords','energies','forces','old_indices')})
    assert not set(arrays[0]['old_indices'])&set(arrays[1]['old_indices'])
    return arrays


def mlp(a,b,c): return nn.Sequential(nn.Linear(a,b),nn.SiLU(),nn.Linear(b,c))

class Potential(nn.Module):
    def __init__(self,kind,width=32,layers=3,cutoff=5.):
        super().__init__();self.kind=kind;self.cutoff=cutoff;self.width=width;self.n_layers=layers
        self.embedding=nn.Embedding(100,width)
        self.register_buffer('centers',torch.linspace(0,cutoff,16))
        self.filters=nn.ModuleList([mlp(16,width,width if kind=='schnet' else 3*width) for _ in range(layers)]) if kind!='egnn' else None
        self.updates=nn.ModuleList([mlp(width if kind=='schnet' else 2*width,width,width if kind!='painn' else 2*width) for _ in range(layers)])
        self.edges=nn.ModuleList([mlp(2*width+16,width,width) for _ in range(layers)]) if kind=='egnn' else None
        self.moves=nn.ModuleList([mlp(width,width,1) for _ in range(layers)]) if kind=='egnn' else None
        self.out=mlp(width,width,1)

    def radial(self,pos):
        delta=pos[:,:,None,:]-pos[:,None,:,:]
        d2=(delta*delta).sum(-1); dist=torch.sqrt(d2+1e-12)
        n=pos.shape[1]; mask=(1-torch.eye(n,device=pos.device))[None,:,:]
        cutoff=.5*(torch.cos(torch.pi*dist/self.cutoff)+1)*(dist<self.cutoff)*mask
        radial=torch.exp(-8*(dist[...,None]-self.centers)**2)*cutoff[...,None]
        return delta,dist,cutoff,radial

    def forward(self,z,pos):
        B,N,_=pos.shape;h=self.embedding(z).expand(B,-1,-1);vec=torch.zeros(B,N,3,self.width,device=pos.device,dtype=pos.dtype)
        for layer in range(self.n_layers):
            delta,dist,cutoff,radial=self.radial(pos)
            if self.kind=='schnet':
                filt=self.filters[layer](radial)*cutoff[...,None]
                msg=(filt*h[:,None,:,:]).sum(2)
                h=h+self.updates[layer](msg)
            elif self.kind=='egnn':
                hi=h[:,:,None,:].expand(-1,-1,N,-1);hj=h[:,None,:,:].expand(-1,N,-1,-1)
                m=self.edges[layer](torch.cat([hi,hj,radial],dim=-1))*cutoff[...,None]
                h=h+self.updates[layer](torch.cat([h,m.sum(2)],dim=-1))
                step=torch.tanh(self.moves[layer](m))*cutoff[...,None]
                pos=pos+(delta*step).sum(2)/max(N-1,1)*.05
            else:
                filt=self.filters[layer](radial)*cutoff[...,None]
                a,b,c=filt.chunk(3,dim=-1);hj=h[:,None,:,:]
                scalar=(a*hj).sum(2)
                direction=(delta/dist[...,None])[...,None]
                vector=(b[...,None,:]*vec[:,None,:,:,:]+c[...,None,:]*hj[...,None,:]*direction).sum(2)
                h=h+scalar;vec=vec+vector
                norm=torch.sqrt((vec*vec).sum(2)+1e-12)
                dh,gate=self.updates[layer](torch.cat([h,norm],dim=-1)).chunk(2,dim=-1)
                h=h+dh;vec=vec+torch.sigmoid(gate)[:,:,None,:]*vec
        return self.out(h).sum(dim=(1,2))


def values(data,idx,device,mean):
    z=torch.as_tensor(data['nuclear_charges'],device=device,dtype=torch.long)[None,:]
    pos=torch.as_tensor(data['coords'][idx],device=device,dtype=torch.float32)
    energy=torch.as_tensor(data['energies'][idx]-mean,device=device,dtype=torch.float32)
    force=torch.as_tensor(data['forces'][idx],device=device,dtype=torch.float32)
    return z,pos,energy,force

def predict(model,z,pos,train=False):
    pos=pos.detach().requires_grad_(True)
    energy=model(z,pos)
    force=-torch.autograd.grad(energy.sum(),pos,create_graph=train)[0]
    return energy,force

def evaluate(model,data,indices,device,mean,batch):
    model.eval();se=sf=count_e=count_f=0
    for start in range(0,len(indices),batch):
        ids=indices[start:start+batch];z,pos,e,f=values(data,ids,device,mean)
        pred,forces=predict(model,z,pos)
        se+=(pred-e).abs().sum().item();sf+=(forces-f).abs().sum().item();count_e+=e.numel();count_f+=f.numel()
    return {'energy_mae':se/count_e,'force_mae':sf/count_f}

def train(kind,train_data,test_data,ntrain,epochs,batch,seed,device,checkpoint_path=None):
    torch.manual_seed(seed);np.random.seed(seed)
    # Train/validation are disjoint subsets of the provided train split.
    perm=np.random.default_rng(seed).permutation(1000);train_ids=perm[:ntrain];val_ids=perm[800:1000]
    assert ntrain<=800 and not set(train_ids)&set(val_ids)
    mean=float(np.mean(train_data['energies'][train_ids]));model=Potential(kind).to(device)
    opt=torch.optim.Adam(model.parameters(),lr=1e-3);best=float('inf');state=None;best_epoch=0
    gpu_start(device);start=time.perf_counter();prior_time=0.;prior_peak=0;start_epoch=0
    rng=np.random.default_rng(seed)
    checkpoint=Checkpoint(checkpoint_path,{'task':'rmd17','kind':kind,'ntrain':ntrain,'epochs':epochs,'batch':batch,'seed':seed,'hashes':HASHES},device) if checkpoint_path else None
    saved=checkpoint.load(model,opt,rng) if checkpoint else None
    if saved:
        start_epoch=saved['epoch'];best=saved['best'];state=saved['best_state'];best_epoch=saved['best_epoch'];prior_time=saved['elapsed'];prior_peak=saved['peak']
    for epoch in range(start_epoch+1,epochs+1):
        model.train()
        for ids in np.array_split(rng.permutation(train_ids),int(np.ceil(ntrain/batch))):
            z,pos,e,f=values(train_data,ids,device,mean);opt.zero_grad(set_to_none=True)
            pe,pf=predict(model,z,pos,True)
            loss=((pe-e)**2).mean()+100*((pf-f)**2).mean()
            loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),100.);opt.step()
        scores=evaluate(model,train_data,val_ids,device,mean,batch)
        if scores['force_mae']<best:
            best=scores['force_mae'];best_epoch=epoch;state={k:v.detach().cpu().clone() for k,v in model.state_dict().items()}
        if checkpoint:checkpoint.save(model,opt,rng,epoch,best,state,best_epoch,prior_time+time.perf_counter()-start,gpu_stop(device,prior_peak))
        print(kind,ntrain,'epoch',epoch,'validation',scores,flush=True)
    model.load_state_dict(state);test=evaluate(model,test_data,np.arange(1000),device,mean,batch)
    peak=gpu_stop(device,prior_peak);seconds=prior_time+time.perf_counter()-start
    return model,mean,{'model':kind,'n_train':ntrain,'epochs':epochs,'best_epoch':best_epoch,'val_force_mae':best,
                        'test':test,'seconds':seconds,'peak_allocated_bytes':peak,'seed':seed,'batch_size':batch}

def md(model,z,pos,steps=100,dt=.1):
    # Force kcal/mol/Å, mass Da, time fs: conversion 4.184e-4 Å/fs².
    masses=torch.where(z==1,1.008,torch.where(z==6,12.011,torch.where(z==8,15.999,14.007))).to(pos.dtype)[...,None]
    velocity=torch.zeros_like(pos);totals=[]
    e,f=predict(model,z,pos)
    for _ in range(steps):
        velocity=velocity+.5*dt*4.184e-4*f/masses
        pos=pos+dt*velocity;e,f=predict(model,z,pos)
        velocity=velocity+.5*dt*4.184e-4*f/masses
        kinetic=.5*(masses*velocity**2).sum()/4.184e-4
        totals.append(float(e.item()+kinetic.item()))
    return max(totals)-min(totals)

def main():
    p=argparse.ArgumentParser();p.add_argument('--root',default='rmd17');p.add_argument('--epochs',type=int,default=100)
    p.add_argument('--batch-size',type=int,default=8);p.add_argument('--seed',type=int,default=42)
    p.add_argument('--sizes',type=int,nargs='+',default=[50,200,800]);p.add_argument('--models',nargs='+',choices=['schnet','egnn','painn'],default=['schnet','egnn','painn'])
    p.add_argument('--output',default='potenciales.json');a=p.parse_args()
    if not torch.cuda.is_available(): raise RuntimeError('Se necesita CUDA')
    train_data,test_data=load_data(a.root);device=torch.device('cuda');output=Path(a.output)
    results=json.loads(output.read_text(encoding='utf-8')) if output.exists() else []
    if any(r['seed']!=a.seed or r['epochs']!=a.epochs or r.get('batch_size',8)!=a.batch_size for r in results):raise ValueError('El archivo de resultados pertenece a otra semilla, lote o presupuesto')
    for n in a.sizes:
        for kind in a.models:
            if any(r['model']==kind and r['n_train']==n for r in results):continue
            model,mean,result=train(kind,train_data,test_data,n,a.epochs,a.batch_size,a.seed,device,str(output)+f'.{kind}.{n}.checkpoint')
            z,pos,_,_=values(test_data,[0],device,mean);result['md_energy_span_kcal_mol']=md(model,z,pos)
            results.append(result);save_json(output,results)
            print('resultado',json.dumps(result),flush=True)

if __name__=='__main__': main()
