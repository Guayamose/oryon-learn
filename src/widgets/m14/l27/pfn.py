"""PFN pequeño para regresión GP; 1 000 000 tareas simuladas en línea."""
import math
import numpy as np
import torch
from torch import nn
torch.set_num_threads(1)
device='cuda' if torch.cuda.is_available() else 'cpu'
torch.manual_seed(27)
grid=torch.linspace(-2,2,16,device=device)
K=torch.exp(-.5*((grid[:,None]-grid[None,:])/.7)**2)
L=torch.linalg.cholesky(K+1e-5*torch.eye(16,device=device))

class PFN(nn.Module):
    def __init__(self):
        super().__init__();self.embed=nn.Linear(3,32)
        layer=nn.TransformerEncoderLayer(32,4,64,dropout=0.,batch_first=True,activation='gelu')
        self.transformer=nn.TransformerEncoder(layer,2,enable_nested_tensor=False)
        self.head=nn.Sequential(nn.Linear(32,32),nn.GELU(),nn.Linear(32,2))
    def forward(self,tokens,padding):
        h=self.transformer(self.embed(tokens),src_key_padding_mask=padding)
        out=self.head(h[:,-1]);return out[:,0],out[:,1].clamp(-3,2)

def batch(n):
    # 16 GP evaluations plus independent observation noise; context can contain
    # 0..6 points; the query is distinct from all sampled context indices.
    f=torch.randn(n,16,device=device)@L.T
    values=f+.1*torch.randn(n,16,device=device)
    inds=torch.rand(n,16,device=device).argsort(dim=1)[:,:7]
    cx=grid[inds[:,:6]];cy=values.gather(1,inds[:,:6]);tx=grid[inds[:,6]]
    nctx=torch.randint(0,7,(n,),device=device)
    pad=torch.arange(6,device=device)[None,:]>=nctx[:,None]
    contexts=torch.stack((cx,cy,torch.ones_like(cx)),dim=-1)
    query=torch.stack((tx,torch.zeros_like(tx),torch.zeros_like(tx)),dim=-1)[:,None,:]
    tokens=torch.cat((contexts,query),dim=1)
    padding=torch.cat((pad,torch.zeros((n,1),device=device,dtype=torch.bool)),dim=1)
    target=values.gather(1,inds[:,6:7]).squeeze(1)
    return tokens,padding,target,inds,nctx

def exact(tokens,padding):
    # Variable-size posterior on the same discrete input grid.
    mus=[];variances=[]
    for tok,mask in zip(tokens,padding):
        c=tok[:-1][~mask[:-1]];target=tok[-1,0]
        if not len(c):mus.append(torch.tensor(0.,device=device));variances.append(torch.tensor(1.01001,device=device));continue
        A=torch.exp(-.5*((c[:,0,None]-c[None,:,0])/.7)**2)+.01001*torch.eye(len(c),device=device)
        k=torch.exp(-.5*((c[:,0]-target)/.7)**2)
        sol=torch.linalg.solve(A,k);mus.append(c[:,1]@sol);variances.append(1.01001-k@sol)
    return torch.stack(mus),torch.stack(variances)

def train(steps=3907,batch_size=256):
    model=PFN().to(device);opt=torch.optim.AdamW(model.parameters(),lr=.0006)
    if device=='cuda':torch.cuda.reset_peak_memory_stats()
    for step in range(steps):
        tokens,padding,target,_,_=batch(batch_size);m,logsd=model(tokens,padding)
        loss=(logsd+.5*((target-m)/logsd.exp())**2).mean()
        opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(model.parameters(),1.);opt.step()
        if (step+1)%1000==0:print('paso',step+1,'tareas',batch_size*(step+1),'NLL sin constante',float(loss.detach()),flush=True)
    model.eval();torch.save(model.state_dict(),'pfn.pt')
    with torch.no_grad():
        tokens,padding,target,_,_=batch(512);m,logsd=model(tokens,padding);mg,vg=exact(tokens,padding)
        print('tareas',steps*batch_size,'dispositivo',device,'memoria GPU máxima MB',torch.cuda.max_memory_allocated()/1e6 if device=='cuda' else 0)
        print('RMSE media contra GP',float(torch.mean((m-mg)**2).sqrt()),'error medio varianza contra GP',float(torch.mean(abs(logsd.exp()**2-vg))))
        print('NLL PFN',float(torch.mean(logsd+.5*((target-m)/logsd.exp())**2+.5*math.log(2*math.pi))),'NLL GP',float(torch.mean(.5*torch.log(2*math.pi*vg)+.5*(target-mg)**2/vg)))
    return model

if __name__=='__main__':train()
