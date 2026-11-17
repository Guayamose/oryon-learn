"""Regresión parcialmente lineal por residuos fuera de pliegue."""
import numpy as np
import warnings
from sklearn.base import clone
from sklearn.model_selection import KFold


def dml_plr(y, t, X, learner, k=2, seed=201, cross_fit=True, orthogonal=True):
    y,t,X=np.asarray(y,float),np.asarray(t,float),np.asarray(X,float)
    if y.ndim!=1 or t.shape!=y.shape or X.ndim!=2 or len(X)!=len(y) or k<2 or k>len(y):
        raise ValueError('Dimensiones o número de pliegues inválidos')
    if not all(np.isfinite(a).all() for a in (y,t,X)): raise ValueError('Datos no finitos')
    l=np.empty_like(y);m=np.empty_like(t)
    folds=list(KFold(n_splits=k,shuffle=True,random_state=seed).split(X)) if cross_fit else [(np.arange(len(y)),np.arange(len(y)))]
    for train,test in folds:
        # LightGBM 4.6/sklearn 1.6 emite este aviso con matrices NumPy aunque
        # el entrenamiento y la predicción conservan el mismo orden de columnas.
        with warnings.catch_warnings():
            warnings.filterwarnings('ignore',message='X does not have valid feature names.*',category=UserWarning)
            l[test]=clone(learner).fit(X[train],y[train]).predict(X[test])
            m[test]=clone(learner).fit(X[train],t[train]).predict(X[test]) if orthogonal else 0.
    v=t-m; residual=y-l
    denom=np.mean(v*v)
    if denom<1e-12: raise ValueError('Tratamiento residual sin variación')
    theta=float(np.mean(v*residual)/denom)
    score=v*(residual-theta*v)
    se=float(np.sqrt(np.mean(score**2)/len(y))/denom)
    return theta,se
