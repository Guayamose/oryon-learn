"""EM generalizado: expertos lineales gaussianos y compuerta softmax."""
import numpy as np
from scipy.special import logsumexp


def gating(X,V):
    logits=np.column_stack((X@V.T,np.zeros(len(X))))
    return np.exp(logits-logsumexp(logits,axis=1,keepdims=True))


def e_step(X,y,W,V,sigma):
    logits=np.column_stack((X@V.T,np.zeros(len(X))))
    log_gate=logits-logsumexp(logits,axis=1,keepdims=True)
    residual=(y[:,None]-X@W.T)/sigma
    scores=log_gate-.5*residual**2-np.log(sigma*np.sqrt(2*np.pi))
    normalizer=logsumexp(scores,axis=1)
    return np.exp(scores-normalizer[:,None]),normalizer.sum()


def m_step(X,y,responsibilities,W,V):
    K=len(W);new_W=W.copy()
    for k in range(K):
        weight=np.sqrt(responsibilities[:,k])
        if np.sum(weight**2)>1e-10:
            new_W[k]=np.linalg.lstsq(weight[:,None]*X,weight*y,rcond=None)[0]
    if K==1:return new_W,V.copy()
    def loss(matrix):
        logits=np.column_stack((X@matrix.T,np.zeros(len(X))))
        logp=logits-logsumexp(logits,axis=1,keepdims=True)
        return -np.sum(responsibilities*logp),np.exp(logp)
    new_V=V.copy();d=X.shape[1]
    for _ in range(20):
        value,p=loss(new_V)
        gradient=((p[:,:-1]-responsibilities[:,:-1]).T@X).ravel()
        if np.linalg.norm(gradient,np.inf)<1e-7:break
        H=np.zeros(((K-1)*d,(K-1)*d))
        for a in range(K-1):
            for b in range(K-1):
                weights=p[:,a]*((1. if a==b else 0.)-p[:,b])
                H[a*d:(a+1)*d,b*d:(b+1)*d]=X.T@(weights[:,None]*X)
        direction=np.linalg.lstsq(H,gradient,rcond=1e-12)[0].reshape(V.shape)
        rate=1.
        while rate>1e-10 and loss(new_V-rate*direction)[0]>value-1e-4*rate*(gradient@direction.ravel()):
            rate*=.5
        if rate<=1e-10:break
        new_V-=rate*direction
    return new_W,new_V


def fit_moe(X,y,K,sigma,seed=0,steps=40):
    rng=np.random.default_rng(seed)
    W=rng.normal(0,1,(K,X.shape[1]))
    V=rng.normal(0,.3,(K-1,X.shape[1]))
    history=[]
    for _ in range(steps):
        r,ll=e_step(X,y,W,V,sigma);history.append(ll)
        W,V=m_step(X,y,r,W,V)
    r,ll=e_step(X,y,W,V,sigma);history.append(ll)
    return W,V,np.asarray(history),r


def piece_data(seed,n):
    rng=np.random.default_rng(seed)
    x=rng.uniform(-1,1,n)
    truth=np.where(x<-.3,1.3+2.2*x,np.where(x<.35,.55-3.2*x,-1.1+1.9*x))
    return np.column_stack((np.ones(n),x)),truth+.12*rng.normal(size=n),truth
