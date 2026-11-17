"""Inferencia exacta en HMM categóricos; A[i,j] pasa de i a j."""
import numpy as np
from scipy.special import logsumexp


def forward(pi,A,B,y):
    pi=np.asarray(pi,float);A=np.asarray(A,float);B=np.asarray(B,float)
    y=np.asarray(y,int);T=len(y);K=len(pi)
    if T==0:raise ValueError('La secuencia debe tener al menos una observación')
    f=np.empty((T,K));c=np.empty(T)
    raw=pi*B[:,y[0]];c[0]=raw.sum()
    if c[0]<=0:raise ValueError('Observaciones imposibles')
    f[0]=raw/c[0]
    for t in range(1,T):
        raw=(f[t-1]@A)*B[:,y[t]];c[t]=raw.sum()
        if c[t]<=0:raise ValueError('Observaciones imposibles')
        f[t]=raw/c[t]
    return f,c,float(np.log(c).sum())


def smooth(pi,A,B,y):
    f,c,ll=forward(pi,A,B,y)
    A=np.asarray(A,float);B=np.asarray(B,float);y=np.asarray(y,int)
    T,K=f.shape;b=np.ones((T,K))
    for t in range(T-2,-1,-1):
        b[t]=A@(B[:,y[t+1]]*b[t+1])/c[t+1]
    gamma=f*b;gamma/=gamma.sum(axis=1,keepdims=True)
    xi=np.empty((T-1,K,K))
    for t in range(T-1):
        xi[t]=f[t,:,None]*A*(B[:,y[t+1]]*b[t+1])[None,:]
        xi[t]/=xi[t].sum()
    return f,gamma,xi,ll


def forward_log(pi,A,B,y):
    y=np.asarray(y,int)
    if len(y)==0:raise ValueError('La secuencia debe tener al menos una observación')
    with np.errstate(divide='ignore'):
        lp=np.log(pi);la=np.log(A);lb=np.log(B)
    v=lp+lb[:,y[0]]
    for obs in y[1:]:v=lb[:,obs]+logsumexp(v[:,None]+la,axis=0)
    return float(logsumexp(v))


def viterbi(pi,A,B,y):
    y=np.asarray(y,int)
    if len(y)==0:raise ValueError('La secuencia debe tener al menos una observación')
    with np.errstate(divide='ignore'):
        lp=np.log(pi);la=np.log(A);lb=np.log(B)
    T=len(y);K=len(pi);d=lp+lb[:,y[0]];back=np.zeros((T,K),dtype=int)
    for t in range(1,T):
        scores=d[:,None]+la
        back[t]=np.argmax(scores,axis=0)
        d=np.max(scores,axis=0)+lb[:,y[t]]
    if not np.isfinite(d.max()):raise ValueError('Observaciones imposibles')
    path=np.empty(T,dtype=int);path[-1]=np.argmax(d)
    for t in range(T-2,-1,-1):path[t]=back[t+1,path[t+1]]
    return path,float(d[path[-1]])


def ffbs(pi,A,B,y,n_samples=1,seed=0):
    """Trayectorias de p(z_1:T | y_1:T), no sorteos marginales independientes."""
    f,_,_=forward(pi,A,B,y);A=np.asarray(A,float)
    rng=np.random.default_rng(seed);T,K=f.shape
    paths=np.empty((n_samples,T),dtype=int)
    paths[:,-1]=rng.choice(K,size=n_samples,p=f[-1])
    for t in range(T-2,-1,-1):
        p=f[t,:,None]*A[:,paths[:,t+1]];p/=p.sum(axis=0,keepdims=True)
        cumulative=np.cumsum(p,axis=0);cumulative[-1]=1.
        paths[:,t]=np.sum(cumulative<rng.random(n_samples)[None,:],axis=0)
    return paths


def simulate(pi,A,B,T,seed=0):
    rng=np.random.default_rng(seed);K=len(pi)
    states=np.empty(T,dtype=int);y=np.empty(T,dtype=int)
    states[0]=rng.choice(K,p=pi);y[0]=rng.choice(B.shape[1],p=B[states[0]])
    for t in range(1,T):
        states[t]=rng.choice(K,p=A[states[t-1]])
        y[t]=rng.choice(B.shape[1],p=B[states[t]])
    return states,y
