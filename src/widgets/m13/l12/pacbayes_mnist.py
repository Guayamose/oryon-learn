"""MNIST 0/1: prior independiente, posterior diagonal y certificado Monte Carlo.

Ejecuta con torch y torchvision instalados. ORYON_MNIST_ROOT permite reutilizar
una descarga; ORYON_PAC_RESULT guarda resultados JSON si se indica.
"""
import json, math, os, time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.func import functional_call
from torchvision.datasets import MNIST

torch.set_num_threads(1)
torch.manual_seed(1312); np.random.seed(1312)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
root=os.environ.get('ORYON_MNIST_ROOT','./data')
train=MNIST(root,train=True,download=True); test=MNIST(root,train=False,download=True)
def binary(ds):
    idx=(ds.targets==0)|(ds.targets==1)
    x=ds.data[idx].float().reshape(-1,784)/255
    y=ds.targets[idx].float()*2-1
    return x.to(device),y.to(device)
X,Y=binary(train); Xt,Yt=binary(test)
perm=torch.randperm(len(Y),device=device); n_prior=3000
Xp,Yp=X[perm[:n_prior]],Y[perm[:n_prior]]; Xc,Yc=X[perm[n_prior:]],Y[perm[n_prior:]]; n=len(Yc)
model=nn.Sequential(nn.Linear(784,8),nn.ReLU(),nn.Linear(8,1)).to(device)
opt=torch.optim.Adam(model.parameters(),lr=.005)
for epoch in range(5):
    order=torch.randperm(len(Yp),device=device)
    for ids in order.split(256):
        opt.zero_grad(); logits=model(Xp[ids]).squeeze(-1)
        loss=torch.nn.functional.softplus(-Yp[ids]*logits).mean(); loss.backward(); opt.step()
prior={name:p.detach().clone() for name,p in model.named_parameters()}
grid=[.005,.02]; delta_pb=.025; delta_mc=.025; draws=256
def kl_div(mu,log_sigma,sigma_prior):
    return sum((math.log(sigma_prior)-log_sigma[k]+(torch.exp(2*log_sigma[k])+(mu[k]-prior[k])**2)/(2*sigma_prior**2)-.5).sum() for k in mu)
def binary_kl(q,p):
    if q<=0:return -math.log1p(-p) if p<1 else math.inf
    if q>=1:return -math.log(p) if p>0 else math.inf
    if p<=0 or p>=1:return math.inf
    return q*math.log(q/p)+(1-q)*math.log((1-q)/(1-p))
def upper(q,c):
    if q>=1:return 1.
    lo,hi=q,1.
    for _ in range(70):
        mid=(lo+hi)/2
        if binary_kl(q,mid)<=c:lo=mid
        else:hi=mid
    return lo
def rates(mu,logs,x,y,count):
    values=[]
    with torch.no_grad():
        for _ in range(count):
            params={k:mu[k]+torch.exp(logs[k])*torch.randn_like(mu[k]) for k in mu}
            err=[]
            for ids in torch.arange(len(y),device=device).split(2048):
                logits=functional_call(model,params,(x[ids],)).squeeze(-1)
                err.append((y[ids]*logits<=0).float())
            values.append(float(torch.cat(err).mean()))
    return np.array(values)
results=[]; start=time.time()
for sigma_prior in grid:
    mu={k:nn.Parameter(v.clone()) for k,v in prior.items()}
    logs={k:nn.Parameter(torch.full_like(v,math.log(sigma_prior))) for k,v in prior.items()}
    optimizer=torch.optim.Adam([{'params':list(mu.values()),'lr':.00002},{'params':list(logs.values()),'lr':.01}])
    for epoch in range(2):
        order=torch.randperm(n,device=device)
        for ids in order.split(256):
            optimizer.zero_grad(); params={k:mu[k]+torch.exp(logs[k])*torch.randn_like(mu[k]) for k in mu}
            margin=Yc[ids]*functional_call(model,params,(Xc[ids],)).squeeze(-1)
            surrogate=torch.sigmoid(-4*margin).mean()
            cost=kl_div(mu,logs,sigma_prior)
            objective=surrogate+torch.sqrt((cost+math.log(2*math.sqrt(n)*len(grid)/delta_pb))/(2*n))
            objective.backward();optimizer.step()
    cost=float(kl_div(mu,logs,sigma_prior).detach()); empirical=rates(mu,logs,Xc,Yc,draws)
    q=float(empirical.mean()); q_upper=min(1.,q+math.sqrt(math.log(len(grid)/delta_mc)/(2*draws)))
    radius=(cost+math.log(2*math.sqrt(n)*len(grid)/delta_pb))/n
    bound=upper(q_upper,radius); test_risk=float(rates(mu,logs,Xt,Yt,32).mean())
    result={'prior_sigma':sigma_prior,'kl':cost,'q_mc':q,'q_upper':q_upper,'bound':bound,'test_mc':test_risk,'draws_cert':draws,'draws_test':32}
    results.append(result);print('prior',sigma_prior,'KL',round(cost,2),'q_MC',round(q,4),'q_sup',round(q_upper,4),'cota',round(bound,4),'test_MC',round(test_risk,4),flush=True)
best=min(results,key=lambda x:x['bound']);out={'seed':1312,'device':str(device),'n_prior':n_prior,'n_cert':n,'n_test':len(Yt),'parameters':sum(v.numel() for v in prior.values()),'prior_epochs':5,'posterior_epochs':2,'delta_pb':delta_pb,'delta_mc':delta_mc,'prior_grid':grid,'results':results,'best':best,'seconds':time.time()-start}
print('mejor cota',round(best['bound'],4),'con',n,'ejemplos de certificación; dispositivo',device,flush=True)
if os.environ.get('ORYON_PAC_RESULT'):
    Path(os.environ['ORYON_PAC_RESULT']).write_text(json.dumps(out,indent=2),encoding='utf-8')
