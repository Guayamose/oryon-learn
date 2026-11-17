"""PSIS educativo: ajuste GPD por máxima verosimilitud y cola suavizada."""
import numpy as np
from scipy.special import logsumexp
from scipy.stats import genpareto

def psis(log_weights):
    log_weights=np.asarray(log_weights,dtype=float)
    if log_weights.ndim!=1 or len(log_weights)<50 or not np.all(np.isfinite(log_weights)):
        raise ValueError('Se necesitan al menos 50 log pesos finitos')
    n=len(log_weights);w=np.exp(log_weights-np.max(log_weights));order=np.argsort(w);m=min(n//5,int(3*np.sqrt(n)))
    cutoff=w[order[-m-1]];excess=w[order[-m:]]-cutoff
    if np.max(excess)<=0:return log_weights-logsumexp(log_weights),np.nan
    k,_,scale=genpareto.fit(excess,floc=0)
    p=(np.arange(m)+.5)/m;smoothed=cutoff+genpareto.ppf(p,k,loc=0,scale=scale)
    w[order[-m:]]=np.minimum(smoothed,w[order[-1]])
    log_smooth=np.log(np.maximum(w,np.finfo(float).tiny))
    return log_smooth-logsumexp(log_smooth),float(k)

def psis_loo(log_likelihood):
    log_likelihood=np.asarray(log_likelihood)
    pointwise=[];ks=[]
    for i in range(log_likelihood.shape[1]):
        logw,k=psis(-log_likelihood[:,i]);pointwise.append(logsumexp(logw+log_likelihood[:,i]));ks.append(k)
    return np.array(pointwise),np.array(ks)
