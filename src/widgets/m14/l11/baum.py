"""Forward-backward logarítmico y Baum-Welch gaussiano multiserie."""
import numpy as np
from scipy.special import logsumexp


def fb(logpi,logA,logB):
    T,K=logB.shape
    if T==0:raise ValueError('Secuencia vacía')
    a=np.empty((T,K));b=np.zeros((T,K));a[0]=logpi+logB[0]
    for t in range(1,T):a[t]=logB[t]+logsumexp(a[t-1,:,None]+logA,axis=0)
    ll=logsumexp(a[-1])
    if not np.isfinite(ll):raise ValueError('Secuencia imposible')
    for t in range(T-2,-1,-1):b[t]=logsumexp(logA+logB[t+1,None,:]+b[t+1,None,:],axis=1)
    gamma=np.exp(a+b-ll)
    xi=np.exp(a[:-1,:,None]+logA[None,:,:]+logB[1:,None,:]+b[1:,None,:]-ll)
    return gamma,xi,float(ll)


def gaussian_emissions(y,mu,var):
    y=np.asarray(y,float)
    return -.5*(np.log(2*np.pi*var)[None,:]+(y[:,None]-mu[None,:])**2/var[None,:])


def baum_gaussian(sequences,pi,A,mu,var,steps=50,var_floor=1e-4,tol=1e-6):
    """Máxima verosimilitud restringida var>=var_floor; sin unir fronteras."""
    pi=np.asarray(pi,float).copy();A=np.asarray(A,float).copy()
    mu=np.asarray(mu,float).copy();var=np.asarray(var,float).copy()
    K=len(pi);history=[]
    for iteration in range(steps+1):
        initial=np.zeros(K);trans=np.zeros((K,K));weight=np.zeros(K)
        sx=np.zeros(K);sx2=np.zeros(K);total=0.
        with np.errstate(divide='ignore'):lp=np.log(pi);la=np.log(A)
        for seq in sequences:
            y=np.asarray(seq,float);g,xi,ll=fb(lp,la,gaussian_emissions(y,mu,var))
            total+=ll;initial+=g[0];trans+=xi.sum(axis=0)
            weight+=g.sum(axis=0);sx+=(g*y[:,None]).sum(axis=0)
            sx2+=(g*y[:,None]**2).sum(axis=0)
        history.append(total)
        if iteration==steps or (iteration>0 and total-history[-2]<tol):break
        pi=initial/initial.sum()
        A=trans/trans.sum(axis=1,keepdims=True)
        mu=sx/weight
        var=np.maximum(sx2/weight-mu**2,var_floor)
    return pi,A,mu,var,np.array(history)


def simulate_gaussian(pi,A,mu,var,lengths,seed=0):
    rng=np.random.default_rng(seed);K=len(pi);sequences=[];states=[]
    for T in lengths:
        z=np.empty(T,dtype=int);y=np.empty(T)
        z[0]=rng.choice(K,p=pi);y[0]=rng.normal(mu[z[0]],np.sqrt(var[z[0]]))
        for t in range(1,T):
            z[t]=rng.choice(K,p=A[z[t-1]])
            y[t]=rng.normal(mu[z[t]],np.sqrt(var[z[t]]))
        sequences.append(y);states.append(z)
    return sequences,states
