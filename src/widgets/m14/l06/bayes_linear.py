"""Regresión lineal bayesiana y puntos fijos de evidencia."""
import numpy as np
from scipy.linalg import cho_factor,cho_solve


def posterior(X,y,alpha,beta):
    X=np.asarray(X,float);y=np.asarray(y,float)
    if alpha<=0 or beta<=0:raise ValueError('precisiones deben ser positivas')
    A=alpha*np.eye(X.shape[1])+beta*X.T@X
    factor=cho_factor(A,lower=True)
    covariance=cho_solve(factor,np.eye(X.shape[1]))
    mean=cho_solve(factor,beta*X.T@y)
    return mean,covariance


def predictive(X_new,mean,covariance,beta):
    X_new=np.asarray(X_new,float)
    return X_new@mean,1/beta+np.einsum('ij,jk,ik->i',X_new,covariance,X_new)


def log_evidence(X,y,alpha,beta):
    X=np.asarray(X,float);y=np.asarray(y,float)
    if alpha<=0 or beta<=0:raise ValueError('precisiones deben ser positivas')
    C=(X@X.T)/alpha+np.eye(len(y))/beta
    factor=cho_factor(C,lower=True)
    logdet=2*np.log(np.diag(factor[0])).sum()
    return -.5*(len(y)*np.log(2*np.pi)+logdet+y@cho_solve(factor,y))


def mackay(X,y,steps=500,tol=1e-10,hyper=1e-6):
    """alpha prior, beta ruido. hyper=1e-6 reproduce hiperpriors de sklearn."""
    X=np.asarray(X,float);y=np.asarray(y,float)
    alpha=1.;beta=1/(np.var(y)+np.finfo(float).eps)
    eig=np.linalg.eigvalsh(X.T@X);previous=None;history=[]
    for _ in range(steps):
        mean,cov=posterior(X,y,alpha,beta)
        gamma=np.sum(beta*eig/(alpha+beta*eig))
        rss=np.sum((y-X@mean)**2)
        alpha=(gamma+2*hyper)/(mean@mean+2*hyper)
        beta=(len(y)-gamma+2*hyper)/(rss+2*hyper)
        history.append((alpha,beta,gamma))
        if previous is not None and np.sum(abs(mean-previous))<tol:break
        previous=mean.copy()
    mean,cov=posterior(X,y,alpha,beta)
    return mean,cov,alpha,beta,np.array(history)


def ard(X,y,steps=1000,tol=1e-8,hyper=1e-6,threshold=1e10):
    """ARD diagonal con poda por precisión y los hiperpriors declarados."""
    X=np.asarray(X,float);y=np.asarray(y,float);n,d=X.shape
    beta=1/(np.var(y)+np.finfo(float).eps);alpha=np.ones(d);keep=np.ones(d,bool)
    previous=None;history=[];mean=np.zeros(d)
    for _ in range(steps):
        ids=np.flatnonzero(keep)
        if not len(ids):break
        A=np.diag(alpha[ids])+beta*X[:,ids].T@X[:,ids]
        factor=cho_factor(A,lower=True);cov=cho_solve(factor,np.eye(len(ids)))
        mean=np.zeros(d);mean[ids]=cho_solve(factor,beta*X[:,ids].T@y)
        rss=np.sum((y-X@mean)**2)
        gamma=1-alpha[ids]*np.diag(cov)
        alpha[ids]=(gamma+2*hyper)/(mean[ids]**2+2*hyper)
        beta=(n-gamma.sum()+2*hyper)/(rss+2*hyper)
        keep=alpha<threshold;mean[~keep]=0
        history.append((alpha.copy(),beta))
        if previous is not None and np.sum(abs(previous-mean))<tol:break
        previous=mean.copy()
    ids=np.flatnonzero(keep);mean=np.zeros(d);cov=np.zeros((d,d))
    if len(ids):
        A=np.diag(alpha[ids])+beta*X[:,ids].T@X[:,ids]
        factor=cho_factor(A,lower=True);cov[np.ix_(ids,ids)]=cho_solve(factor,np.eye(len(ids)))
        mean[ids]=cho_solve(factor,beta*X[:,ids].T@y)
    return mean,cov,alpha,beta,history
