"""Mezcla Bernoulli binaria, EM con probabilidades restringidas."""
import numpy as np
from scipy.special import logsumexp


def bernoulli_estep(X,pi,means):
    logjoint=np.log(pi)+X@np.log(means).T+(1-X)@np.log1p(-means).T
    norm=logsumexp(logjoint,axis=1)
    return np.exp(logjoint-norm[:,None]),norm.sum()


def bernoulli_em(X,K,seed=3,steps=30,eps=1e-6):
    X=np.asarray(X,float)
    rng=np.random.default_rng(seed)
    means=rng.uniform(.2,.8,(K,X.shape[1]));pi=np.full(K,1/K)
    history=[]
    for _ in range(steps):
        r,ll=bernoulli_estep(X,pi,means);history.append(ll)
        totals=r.sum(axis=0)
        pi=totals/totals.sum()
        means=np.clip((r.T@X)/totals[:,None],eps,1-eps)
    r,ll=bernoulli_estep(X,pi,means);history.append(ll)
    return pi,means,np.asarray(history),r
