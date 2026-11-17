"""ABC rechazo y ABC-SMC para Lotka-Volterra y un control conjugado."""
import numpy as np
from scipy.special import logsumexp

def lotka(theta):
    """Euler explícito; observaciones deterministas en t=1,2,3."""
    theta=np.atleast_2d(theta);x=np.full(len(theta),30.);y=np.full(len(theta),4.);out=[]
    for t in range(60):
        dx=theta[:,0]*x-.02*x*y;dy=.01*x*y-theta[:,1]*y
        x=np.maximum(x+.05*dx,0);y=np.maximum(y+.05*dy,0)
        if (t+1)%20==0:out.extend([x.copy(),y.copy()])
    return np.stack(out,axis=1)

def prior(rng,n,model):
    return rng.uniform([.4,.3],[1.6,1.3],size=(n,2)) if model=='lv' else rng.normal(size=(n,1))
def logprior(theta,model):
    if model=='lv':
        inside=np.all((theta>=[.4,.3])&(theta<=[1.6,1.3]),axis=-1)
        return np.where(inside,-np.log(1.2),-np.inf)
    return -.5*theta[...,0]**2-.5*np.log(2*np.pi)
def simulate(theta,rng,model):
    return lotka(theta)+rng.normal(0,2,(len(theta),6)) if model=='lv' else theta+rng.normal(size=(len(theta),1))
def distance(x,obs,model):
    return np.sqrt(np.mean(((x-obs)/2)**2,axis=1)) if model=='lv' else abs(x[:,0]-obs)

def smc(obs,model,seed=27,n=120):
    rng=np.random.default_rng(seed);theta=prior(rng,4000,model);x=simulate(theta,rng,model);dist=distance(x,obs,model)
    keep=np.argsort(dist)[:n];theta=theta[keep];dist=dist[keep];weights=np.ones(n)/n;calls=4000
    history=[(float(dist.max()),calls,float(1/(weights@weights)))]
    for _ in range(2):
        eps=float(np.quantile(dist,.6));cov=np.atleast_2d(np.cov(theta.T,aweights=weights))*2+np.eye(theta.shape[1])*1e-5
        L=np.linalg.cholesky(cov);inv=np.linalg.inv(cov);logdet=np.linalg.slogdet(cov)[1];accepted=[];ad=[]
        for batch in range(500):
            parent=rng.choice(n,size=400,p=weights);proposal=theta[parent]+rng.normal(size=(400,theta.shape[1]))@L.T
            valid=np.isfinite(logprior(proposal,model));candidates=proposal[valid];calls+=len(candidates)
            if not len(candidates):continue
            dd=distance(simulate(candidates,rng,model),obs,model);mask=dd<=eps
            if mask.any():accepted.extend(candidates[mask]);ad.extend(dd[mask])
            if len(accepted)>=n:break
        if len(accepted)<n:raise RuntimeError('presupuesto de simulación insuficiente')
        new=np.array(accepted[:n]);dist=np.array(ad[:n]);diff=new[:,None,:]-theta[None,:,:]
        logkernel=-.5*np.einsum('nki,ij,nkj->nk',diff,inv,diff)-.5*(theta.shape[1]*np.log(2*np.pi)+logdet)
        logw=logprior(new,model)-logsumexp(np.log(weights)[None,:]+logkernel,axis=1)
        weights=np.exp(logw-logsumexp(logw));theta=new
        history.append((eps,calls,float(1/(weights@weights))))
    return theta,weights,history

if __name__=='__main__':
    rng=np.random.default_rng(33);truth=np.array([[1.,.7]])
    obs=simulate(truth,rng,'lv')[0]
    particles,weights,history=smc(obs,'lv');print('Lotka observación',obs,'ABC-SMC',history,'media',weights@particles)
    particles,weights,history=smc(1.,'normal');mean=float(weights@particles[:,0]);var=float(weights@((particles[:,0]-mean)**2))
    print('Normal conjugada ABC-SMC',history,'media',mean,'varianza',var,'exacta',.5,.5)
