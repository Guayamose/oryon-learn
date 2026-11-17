"""sbi NPE sobre SIR discreto, SBC marginal y ABC-SMC con mismo simulador."""
import numpy as np
import torch
from scipy.special import logsumexp
from sbi.inference import NPE
from sbi.neural_nets import posterior_nn
from sbi.utils import BoxUniform
import sbi
torch.set_num_threads(1);torch.manual_seed(27)
device='cuda' if torch.cuda.is_available() else 'cpu'
low=np.array([.6,.1]);high=np.array([1.8,.6])
def sir(theta):
    # Euler dt=.1, proporciones, infectados en t=2,4,6,8,10.
    theta=np.atleast_2d(theta);S=np.full(len(theta),.95);I=np.full(len(theta),.05);out=[]
    for j in range(100):
        inc=.1*theta[:,0]*S*I;rec=.1*theta[:,1]*I;S-=inc;I+=inc-rec
        if (j+1)%20==0:out.append(I.copy())
    return np.stack(out,axis=1)
def simulate(theta,rng):return sir(theta)+rng.normal(0,.02,(len(theta),5))

def abc_smc(obs,seed=40,n=150):
    rng=np.random.default_rng(seed);theta=rng.uniform(low,high,(4000,2));d=np.sqrt(np.mean(((simulate(theta,rng)-obs)/.02)**2,axis=1));calls=4000
    ix=np.argsort(d)[:n];theta=theta[ix];d=d[ix];weights=np.ones(n)/n;history=[(float(d.max()),calls)]
    for _ in range(2):
        eps=float(np.quantile(d,.6));C=2*np.cov(theta.T,aweights=weights)+1e-6*np.eye(2);L=np.linalg.cholesky(C);inv=np.linalg.inv(C);ld=np.linalg.slogdet(C)[1];new=[];newd=[]
        for _ in range(1000):
            idx=rng.choice(n,400,p=weights);p=theta[idx]+rng.normal(size=(400,2))@L.T
            p=p[np.all((p>=low)&(p<=high),axis=1)];calls+=len(p)
            if not len(p):continue
            dd=np.sqrt(np.mean(((simulate(p,rng)-obs)/.02)**2,axis=1));ok=dd<=eps
            new.extend(p[ok]);newd.extend(dd[ok])
            if len(new)>=n:break
        if len(new)<n:raise RuntimeError('insuficientes aceptaciones ABC')
        new=np.array(new[:n]);d=np.array(newd[:n]);diff=new[:,None,:]-theta[None,:,:]
        logk=-.5*np.einsum('nki,ij,nkj->nk',diff,inv,diff)-.5*(2*np.log(2*np.pi)+ld)
        logw=-np.log(np.prod(high-low))-logsumexp(np.log(weights)[None,:]+logk,axis=1)
        weights=np.exp(logw-logsumexp(logw));theta=new;history.append((eps,calls))
    return theta,weights,history

rng=np.random.default_rng(27);ntrain=6000
theta=rng.uniform(low,high,(ntrain,2));x=simulate(theta,rng)
prior=BoxUniform(low=torch.tensor(low,dtype=torch.float32,device=device),high=torch.tensor(high,dtype=torch.float32,device=device),device=device)
inference=NPE(prior=prior,density_estimator=posterior_nn(model='maf',hidden_features=32,num_transforms=3),device=device)
inference.append_simulations(torch.tensor(theta,dtype=torch.float32),torch.tensor(x,dtype=torch.float32))
network=inference.train(training_batch_size=256,max_num_epochs=60,stop_after_epochs=10,show_train_summary=False)
posterior=inference.build_posterior(network)
print('sbi',sbi.__version__,'torch',torch.__version__,'device',device,'simulaciones NPE',ntrain)
true=np.array([[1.2,.3]]);obs=simulate(true,np.random.default_rng(41))[0]
post=posterior.sample((500,),x=torch.tensor(obs,dtype=torch.float32,device=device),show_progress_bars=False).cpu().numpy()
abc,w,history=abc_smc(obs);print('SIR observado',obs,'NPE media',post.mean(0),'ABC media',w@abc,'ABC tolerancia/simulaciones',history)
# Datos nuevos del prior, independientes del entrenamiento; rangos SBC marginales.
validation_theta=rng.uniform(low,high,(80,2));validation_x=simulate(validation_theta,rng);ranks=[];coverage=[]
for t,xx in zip(validation_theta,validation_x):
    draw=posterior.sample((200,),x=torch.tensor(xx,dtype=torch.float32,device=device),show_progress_bars=False).cpu().numpy()
    ranks.append(np.sum(draw<t,axis=0));lo,hi=np.quantile(draw,[.05,.95],axis=0);coverage.append((lo<=t)&(t<=hi))
ranks=np.asarray(ranks);coverage=np.asarray(coverage)
print('cobertura marginal 90%',coverage.mean(axis=0),'80 replicaciones')
for j in range(2):print('rangos SBC parámetro',j,np.histogram(ranks[:,j],bins=np.linspace(0,201,11))[0])
