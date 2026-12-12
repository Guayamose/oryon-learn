"""Comparación pequeña de energía molecular: EGNN y transformer aumentado.

Requiere NPZ rMD17 aspirin train/test, NumPy y PyTorch. Ejemplo:
python symmetry_lab.py --train rmd17_aspirin_train_01.npz --test rmd17_aspirin_test_01.npz
"""
import argparse, json, os
from pathlib import Path
from time import perf_counter
import numpy as np
import torch
from torch import nn

parser=argparse.ArgumentParser()
parser.add_argument('--train',required=True);parser.add_argument('--test',required=True)
parser.add_argument('--out',default='symmetry_results.json')
parser.add_argument('--epochs',type=int,default=20)
parser.add_argument('--seeds',type=int,nargs='+',default=[40])
parser.add_argument('--threads',type=int,default=4)
args=parser.parse_args()
torch.set_num_threads(args.threads)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')


def rotations(batch):
    q,r=torch.linalg.qr(torch.randn(batch,3,3,device=device))
    signs=torch.sign(torch.diagonal(r,dim1=-2,dim2=-1));q=q*signs[:,None,:]
    det=torch.linalg.det(q);q[:,:,0]*=det[:,None]
    return q


def mlp(inp,out,width):return nn.Sequential(nn.Linear(inp,width),nn.SiLU(),nn.Linear(width,out))


class Equivariant(nn.Module):
    def __init__(self,width):
        super().__init__();self.emb=nn.Embedding(10,width)
        self.edge=nn.ModuleList([mlp(2*width+1,width,width) for _ in range(2)])
        self.node=nn.ModuleList([mlp(2*width,width,width) for _ in range(2)])
        self.coordinate=nn.ModuleList([mlp(width,1,width) for _ in range(2)])
        self.head=mlp(width,1,width)

    def forward(self,z,x):
        B,N,_=x.shape;h=self.emb(z).expand(B,-1,-1)
        mask=(1-torch.eye(N,device=x.device))[None,:,:,None]
        for edge,node,coordinate in zip(self.edge,self.node,self.coordinate):
            rel=x[:,:,None,:]-x[:,None,:,:];d2=(rel*rel).sum(-1,keepdim=True)
            hi=h[:,:,None,:].expand(-1,-1,N,-1);hj=h[:,None,:,:].expand(-1,N,-1,-1)
            m=edge(torch.cat((hi,hj,d2),-1))*mask
            agg=m.sum(2)/(N-1);h=h+node(torch.cat((h,agg),-1))
            x=x+(rel*torch.tanh(coordinate(m))*mask).sum(2)/(N-1)*0.05
        return self.head(h.mean(1)).squeeze(-1)


class AugmentedTransformer(nn.Module):
    def __init__(self,width):
        super().__init__();self.emb=nn.Embedding(10,width);self.pos=nn.Linear(3,width)
        layer=nn.TransformerEncoderLayer(width,4,2*width,dropout=0.,batch_first=True)
        self.encoder=nn.TransformerEncoder(layer,2,enable_nested_tensor=False)
        self.head=mlp(width,1,width)

    def forward(self,z,x):
        h=self.emb(z).expand(len(x),-1,-1)+self.pos(x)
        return self.head(self.encoder(h).mean(1)).squeeze(-1)


def experiment(train,test,size,width,kind,seed):
    torch.manual_seed(seed+width)
    z=torch.tensor(train['nuclear_charges'].astype(np.int64),device=device)[None,:]
    mean=float(train['energies'][:size].mean());std=float(train['energies'][:size].std())
    def convert(data,count):
        x=data['coords'][:count];x=x-x.mean(axis=1,keepdims=True)
        y=(data['energies'][:count]-mean)/std
        return torch.tensor(x,dtype=torch.float32,device=device),torch.tensor(y,dtype=torch.float32,device=device)
    X,Y=convert(train,size);testX,testY=convert(test,256)
    model=(Equivariant(width) if kind=='egnn' else AugmentedTransformer(width)).to(device)
    opt=torch.optim.Adam(model.parameters(),lr=0.001)
    if device.type=='cuda':torch.cuda.synchronize()
    start=perf_counter();updates=0
    for epoch in range(args.epochs):
        for ix in torch.randperm(size,device=device).split(32):
            x=X[ix]
            if kind=='transformer': x=x@rotations(len(x))
            pred=model(z,x);loss=(pred-Y[ix]).square().mean()
            opt.zero_grad();loss.backward();opt.step();updates+=1
    if device.type=='cuda':torch.cuda.synchronize()
    elapsed=perf_counter()-start
    model.eval()
    with torch.no_grad():
        original=model(z,testX); rotated=model(z,testX@rotations(len(testX)))
        mae=((original-testY).abs().mean()*std).item()
        rotation_delta=((original-rotated).abs().mean()*std).item()
    return {'data':size,'width':width,'model':kind,'seed':seed,'epochs':args.epochs,'updates':updates,
            'train_wall_seconds':elapsed,'parameters':sum(p.numel() for p in model.parameters()),
            'mae_kcal_per_mol':mae,'rotation_delta_kcal_per_mol':rotation_delta}


def main():
    output=Path(args.out)
    # Reserve a new output atomically: a previous run may use different inputs.
    with output.open('x',encoding='utf8') as handle:
        json.dump([],handle)
    train=np.load(args.train);test=np.load(args.test)
    results=[]
    def save():
        temp=output.with_suffix(output.suffix+'.tmp')
        with temp.open('w',encoding='utf8') as handle:
            json.dump(results,handle,indent=2);handle.flush();os.fsync(handle.fileno())
        os.replace(temp,output)
    print('device',device,'train',len(train['energies']),'test',len(test['energies']),flush=True)
    if device.type=='cuda':torch.cuda.reset_peak_memory_stats()
    for size in (100,300,1000):
        for width in (16,32):
            for kind in ('egnn','transformer'):
                for seed in args.seeds:
                    if any(r['data']==size and r['width']==width and r['model']==kind and r['seed']==seed and r['epochs']==args.epochs for r in results):continue
                    row=experiment(train,test,size,width,kind,seed);results.append(row)
                    print(json.dumps(row),flush=True)
                    save()
    for width in (16,32):
        for kind in ('egnn','transformer'):
            for seed in args.seeds:
                rows=[r for r in results if r['width']==width and r['model']==kind and r['seed']==seed and r['epochs']==args.epochs]
                slope=np.polyfit(np.log([r['data'] for r in rows]),np.log([r['mae_kcal_per_mol'] for r in rows]),1)[0]
                print('pendiente descriptiva',kind,width,'semilla',seed,float(slope),flush=True)
    save()
    print('pico CUDA MiB',torch.cuda.max_memory_allocated()/2**20 if device.type=='cuda' else 0,flush=True)


if __name__=='__main__':main()
