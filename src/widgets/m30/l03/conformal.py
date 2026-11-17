"""Conformal split, CQR y conjuntos LAC/APS/RAPS."""
import numpy as np
from scipy.stats import norm,beta

def qhat(scores,alpha):
    scores=np.asarray(scores);n=len(scores);k=int(np.ceil((n+1)*(1-alpha)))
    if not 0<alpha<1:raise ValueError('alpha debe estar en (0,1)')
    return np.inf if k>n else float(np.partition(scores,k-1)[k-1])

def class_scores(probs,u,method='aps',lam=0.,kreg=0):
    """Una U por fila, compartida entre clases: conjuntos anidados."""
    probs=np.asarray(probs);u=np.asarray(u);order=np.argsort(-probs,axis=1,kind='stable')
    ordered=np.take_along_axis(probs,order,axis=1);previous=np.cumsum(ordered,axis=1)-ordered
    rank=np.arange(1,probs.shape[1]+1)[None,:]
    if method=='lac':score=1-ordered
    elif method in ('aps','raps'):
        score=previous+u[:,None]*ordered+(lam*np.maximum(rank-kreg,0) if method=='raps' else 0)
    else:raise ValueError('método desconocido')
    result=np.empty_like(score);np.put_along_axis(result,order,score,axis=1);return result

def prediction_sets(probs,cal_probs,cal_y,alpha,rng,method='aps',lam=0.,kreg=0,randomized=True):
    uc=rng.random(len(cal_y)) if randomized else np.zeros(len(cal_y))
    ut=rng.random(len(probs)) if randomized else np.zeros(len(probs))
    sc=class_scores(cal_probs,uc,method,lam,kreg);threshold=qhat(sc[np.arange(len(cal_y)),cal_y],alpha)
    return class_scores(probs,ut,method,lam,kreg)<=threshold,threshold

def summarize(sets,labels,probs):
    covered=sets[np.arange(len(labels)),labels];sizes=sets.sum(1);difficulty=probs.max(1)<.8
    for name,mask in [('total',np.ones(len(labels),bool)),('difícil',difficulty),('fácil',~difficulty)]:
        if mask.any():print(name,'n',mask.sum(),'cobertura',covered[mask].mean(),'tamaño',sizes[mask].mean())
