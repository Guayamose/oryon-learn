"""BP síncrona amortiguada en Ising y referencia por enumeración."""
import itertools
import numpy as np
from scipy.special import logsumexp


def grid_edges(n):
    return [(j*n+i,j*n+i+1) for j in range(n) for i in range(n-1)]+[(j*n+i,(j+1)*n+i) for j in range(n-1) for i in range(n)]


def exact_ising(n,J,h):
    edges=grid_edges(n);states=np.array(list(itertools.product((-1.,1.),repeat=n*n)))
    logp=states@np.asarray(h)+J*sum(states[:,i]*states[:,j] for i,j in edges)
    p=np.exp(logp-logsumexp(logp))
    return (p[:,None]*(states==1)).sum(axis=0)


def loopy_bp(n,J,h,damping=0.,steps=100,tol=1e-9,seed=1):
    if not 0<=damping<1:raise ValueError('amortiguación en [0,1)')
    edges=grid_edges(n);neighbors=[[] for _ in range(n*n)]
    for i,j in edges:neighbors[i].append(j);neighbors[j].append(i)
    rng=np.random.default_rng(seed);messages={}
    for i in range(n*n):
        for j in neighbors[i]:
            p=rng.uniform(.4,.6,2);messages[i,j]=p/p.sum()
    spins=np.array([-1.,1.]);history=[]
    for _ in range(steps):
        new={};change=0.
        for (i,j),old in messages.items():
            field=h[i]*spins
            for k in neighbors[i]:
                if k!=j:field=field+np.log(messages[k,i])
            logm=logsumexp(field[:,None]+J*spins[:,None]*spins[None,:],axis=0)
            proposal=np.exp(logm-logsumexp(logm))
            new[i,j]=damping*old+(1-damping)*proposal
            change=max(change,np.max(abs(new[i,j]-old)))
        messages=new;history.append(change)
        if change<tol:break
    marginal=[]
    for i in range(n*n):
        logb=h[i]*spins
        for k in neighbors[i]:logb=logb+np.log(messages[k,i])
        marginal.append(np.exp(logb-logsumexp(logb))[1])
    return np.array(marginal),np.array(history)
