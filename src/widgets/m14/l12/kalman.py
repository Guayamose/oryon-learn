"""Filtro lineal gaussiano con Joseph, datos ausentes y log-evidencia."""
import numpy as np
from scipy.linalg import cho_factor,cho_solve


def predict(mean,cov,F,Q,u=None,B=None):
    mean=np.asarray(F)@mean
    if u is not None:
        if B is None:raise ValueError('Falta matriz de control B')
        mean=mean+np.asarray(B)@np.atleast_1d(u)
    cov=np.asarray(F)@cov@np.asarray(F).T+Q
    return mean,(cov+cov.T)/2


def update(mean,cov,y,H,R):
    """NaN omite componentes de observación; m0,P0 son prior del mismo instante."""
    y=np.atleast_1d(np.asarray(y,float));H=np.atleast_2d(H);R=np.atleast_2d(R)
    mask=np.isfinite(y)
    if not mask.any():return mean,cov,0.,np.nan,np.array([])
    y=y[mask];H=H[mask,:];R=R[np.ix_(mask,mask)]
    innovation=y-H@mean;S=H@cov@H.T+R
    factor=cho_factor(S,lower=True)
    K=cho_solve(factor,H@cov).T
    z=cho_solve(factor,innovation);nis=float(innovation@z)
    logdet=2*np.log(np.diag(factor[0])).sum()
    loglik=-.5*(len(y)*np.log(2*np.pi)+logdet+nis)
    mean=mean+K@innovation
    J=np.eye(len(mean))-K@H
    cov=J@cov@J.T+K@R@K.T
    return mean,(cov+cov.T)/2,float(loglik),nis,innovation


def filter_sequence(y,m0,P0,F,Q,H,R):
    """m0,P0 son prior en t=0; la primera predicción es para t=1."""
    m=np.asarray(m0,float).copy();P=np.asarray(P0,float).copy()
    means=[];covs=[];ll=0.;nis=[];innovations=[]
    for t,obs in enumerate(y):
        if t:m,P=predict(m,P,F,Q)
        m,P,ell,n,v=update(m,P,obs,H,R)
        means.append(m.copy());covs.append(P.copy());ll+=ell
        nis.append(n);innovations.append(v)
    return np.array(means),np.array(covs),ll,np.array(nis),innovations
