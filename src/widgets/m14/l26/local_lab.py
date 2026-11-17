"""MLP, Laplace de última capa, MC dropout y conjunto sobre dos tareas.

Datos: dos lunas sintéticas y Airfoil Self-Noise (UCI, URL fija). No afirma
equivalencia de presupuestos ni generalización fuera de estos conjuntos.
"""
import io, zipfile, urllib.request, hashlib
import numpy as np
import torch
from torch import nn
from sklearn.datasets import make_moons
from sklearn.model_selection import train_test_split
from sklearn.metrics import roc_auc_score
from scipy.special import ndtr
from scipy.optimize import minimize

torch.set_num_threads(1)
device = 'cuda' if torch.cuda.is_available() else 'cpu'
print('dispositivo', device, 'torch', torch.__version__)
seed = 26
rng = np.random.default_rng(seed)

class Net(nn.Module):
    def __init__(self, d, dropout=.1):
        super().__init__()
        self.features = nn.Sequential(nn.Linear(d, 32), nn.Tanh(), nn.Dropout(dropout),
                                      nn.Linear(32, 32), nn.Tanh(), nn.Dropout(dropout))
        self.last = nn.Linear(32, 1)
    def forward(self, x): return self.last(self.features(x)).squeeze(-1)

def fit(x, y, task, seed, steps=800):
    torch.manual_seed(seed)
    net = Net(x.shape[1]).to(device)
    opt = torch.optim.Adam(net.parameters(), lr=.01, weight_decay=1e-4)
    x, y = torch.tensor(x, dtype=torch.float32, device=device), torch.tensor(y, dtype=torch.float32, device=device)
    for _ in range(steps):
        net.train(); opt.zero_grad(); pred=net(x)
        loss = nn.functional.binary_cross_entropy_with_logits(pred,y) if task=='class' else ((pred-y)**2).mean()/2
        loss.backward(); opt.step()
    net.eval(); return net

def phi(net,x):
    with torch.no_grad():
        a=net.features(torch.as_tensor(x,dtype=torch.float32,device=device)).cpu().numpy()
    return np.column_stack((a,np.ones(len(a))))

def posterior(net,x,y,task,precision=1):
    X=phi(net,x); w=np.r_[net.last.weight.detach().cpu().numpy().ravel(),net.last.bias.detach().cpu().numpy()]
    z=X@w
    if task=='class':
        def objective(v):
            z=X@v; p=1/(1+np.exp(-np.clip(z,-40,40)))
            return (np.logaddexp(0,z).sum()-y@z+.5*precision*(v@v), X.T@(p-y)+precision*v)
        opt=minimize(objective,w,jac=True,method='BFGS',options={'gtol':1e-8});w=opt.x
        z=X@w;p=1/(1+np.exp(-np.clip(z,-40,40))); noise=1.; weight=p*(1-p)
    else:
        noise=max(np.mean((y-z)**2),.01); weight=np.full(len(x),1/noise)
        w=np.linalg.solve(X.T@(weight[:,None]*X)+precision*np.eye(X.shape[1]),X.T@(weight*y))
    H=X.T@(weight[:,None]*X)+precision*np.eye(X.shape[1])
    return w,np.linalg.inv(H),noise

def predictions(nets,x,y,xt,task,method):
    net=nets[0]
    if method=='laplace':
        w,cov,noise=posterior(net,x,y,task); X=phi(net,xt)
        # probit approximation to the logistic-normal integral
        m=X@w; v=np.einsum('ij,jk,ik->i',X,cov,X)
        if task=='class': return 1/(1+np.exp(-m/np.sqrt(1+np.pi*v/8))),None
        return m,np.maximum(noise+v,1e-6)
    vals=[]
    chosen=nets if method=='ensemble' else [net]*50 if method=='dropout' else [net]
    with torch.no_grad():
        for m in chosen:
            m.train(method=='dropout'); v=m(torch.as_tensor(xt,dtype=torch.float32,device=device)).cpu().numpy()
            vals.append(1/(1+np.exp(-np.clip(v,-40,40))) if task=='class' else v)
            m.eval()
    vals=np.array(vals)
    if task=='class': return vals.mean(0),None
    residual=np.mean((y-net(torch.as_tensor(x,dtype=torch.float32,device=device)).detach().cpu().numpy())**2)
    return vals.mean(0),np.maximum(vals.var(0)+residual,1e-6)

def metrics(y,p,var,task):
    if task=='class':
        p=np.clip(p,1e-7,1-1e-7); nll=-np.mean(y*np.log(p)+(1-y)*np.log(1-p))
        conf=np.maximum(p,1-p); correct=(p>=.5)==y; ece=0.
        for lo in np.linspace(0,1,11)[:-1]:
            mask=(conf>=lo)&(conf<(lo+.1) if lo<.9 else conf<=1)
            if mask.any(): ece+=mask.mean()*abs(correct[mask].mean()-conf[mask].mean())
        return nll,ece
    nll=np.mean(.5*np.log(2*np.pi*var)+.5*(y-p)**2/var)
    z=np.abs(y-p)/np.sqrt(var)
    levels=np.arange(.1,1.,.1); empirical=np.array([(2*ndtr(z)-1<=v).mean() for v in levels])
    return nll,np.mean(np.abs(empirical-levels))

def run(name,X,y,task):
    x,xte,yt,yte=train_test_split(X,y,test_size=.25,random_state=seed,stratify=y if task=='class' else None)
    mean=x.mean(0); scale=x.std(0); scale[scale==0]=1; x=(x-mean)/scale; xte=(xte-mean)/scale
    if task=='reg':
        ym,ys=yt.mean(),yt.std(); yt=(yt-ym)/ys; yte=(yte-ym)/ys
    nets=[fit(x,yt,task,seed+i) for i in range(5)]
    # Synthetic covariate shift, deliberately overlapping, is not a real OOD benchmark.
    ood=rng.normal(3,1,size=xte.shape)
    print('\n',name,'n',len(x),len(xte),'synthetic OOD N(3,1), shifted standardized features')
    for method in ['map','laplace','dropout','ensemble']:
        p,v=predictions(nets,x,yt,xte,task,method); po,vo=predictions(nets,x,yt,ood,task,method)
        nll,ece=metrics(yte,p,v,task)
        score=(lambda q: -(q*np.log(np.clip(q,1e-8,1))+(1-q)*np.log(np.clip(1-q,1e-8,1)))) if task=='class' else None
        s=score(p) if task=='class' else v; so=score(po) if task=='class' else vo
        auc=roc_auc_score(np.r_[np.zeros(len(s)),np.ones(len(so))],np.r_[s,so])
        print(method,'NLL',round(nll,4),'ECE' if task=='class' else 'coverage calibration error',round(ece,4),'OOD AUROC',round(auc,4))
    return nets,x,yt

if __name__ == '__main__':
    X,y=make_moons(n_samples=600,noise=.20,random_state=seed)
    classification=run('dos lunas',X,y,'class')
    url='https://archive.ics.uci.edu/static/public/291/airfoil+self+noise.zip'
    raw=urllib.request.urlopen(url,timeout=60).read()
    print('UCI SHA256 zip',hashlib.sha256(raw).hexdigest())
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        a=np.loadtxt(io.BytesIO(z.read('airfoil_self_noise.dat')))
    regression=run('UCI Airfoil Self-Noise',a[:,:-1],a[:,-1],'reg')
