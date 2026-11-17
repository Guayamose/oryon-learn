"""Validación temporal con intervalos cerrados y unidades de tiempo numéricas."""
from itertools import combinations
import numpy as np
from sklearn.model_selection import KFold
from sklearn.linear_model import Ridge

def purge(train_idx,test_idx,starts,ends,embargo=0):
    starts=np.asarray(starts);ends=np.asarray(ends)
    train=np.asarray(train_idx,int);test=np.asarray(test_idx,int)
    if starts.shape!=ends.shape or np.any(ends<starts) or embargo<0: raise ValueError('Intervalos inválidos')
    allowed=np.ones(len(train),bool)
    for j in test:
        overlap=(starts[train]<=ends[j])&(ends[train]>=starts[j])
        after=(starts[train]>ends[j])&(starts[train]<=ends[j]+embargo)
        allowed &= ~(overlap|after)
    return train[allowed]

class PurgedKFold:
    def __init__(self,starts,ends,n_splits=5,embargo=0):
        self.starts=np.asarray(starts);self.ends=np.asarray(ends);self.n_splits=n_splits;self.embargo=embargo
    def get_n_splits(self,X=None,y=None,groups=None): return self.n_splits
    def split(self,X,y=None,groups=None):
        if len(X)!=len(self.starts) or np.any(np.diff(self.starts)<0): raise ValueError('Longitudes u orden temporal inválidos')
        for train,test in KFold(self.n_splits,shuffle=False).split(X):
            yield purge(train,test,self.starts,self.ends,self.embargo),test

class CombinatorialPurgedCV:
    def __init__(self,starts,ends,n_groups=6,n_test=2,embargo=0):
        self.starts=np.asarray(starts);self.ends=np.asarray(ends);self.n_groups=n_groups;self.n_test=n_test;self.embargo=embargo
    def get_n_splits(self,X=None,y=None,groups=None):
        from math import comb
        return comb(self.n_groups,self.n_test)
    def split(self,X,y=None,groups=None):
        if len(X)!=len(self.starts) or np.any(np.diff(self.starts)<0): raise ValueError('Longitudes u orden temporal inválidos')
        blocks=np.array_split(np.arange(len(X)),self.n_groups)
        for chosen in combinations(range(self.n_groups),self.n_test):
            test=np.concatenate([blocks[i] for i in chosen])
            train=np.concatenate([blocks[i] for i in range(self.n_groups) if i not in chosen])
            yield purge(train,test,self.starts,self.ends,self.embargo),test

def paths_six_two():
    """Cinco emparejamientos perfectos de seis grupos; cada pareja aparece una vez."""
    players=list(range(6));paths=[]
    for _ in range(5):
        paths.append([tuple(sorted((players[i],players[5-i]))) for i in range(3)])
        players=[players[0],players[-1],*players[1:-1]]
    return paths

def walk_forward(n,initial,test_size,window=None):
    if initial<=0 or test_size<=0 or initial>=n: raise ValueError('Ventanas inválidas')
    for cut in range(initial,n,test_size):
        start=0 if window is None else max(0,cut-window)
        yield np.arange(start,cut),np.arange(cut,min(cut+test_size,n))

def nested_ridge(x,y,ends,initial=120,test_size=20,window=None,alphas=(.1,1.,10.)):
    """Selección cronológica interna; entrenamiento externo purgado por fin de etiqueta."""
    x=np.asarray(x);y=np.asarray(y);ends=np.asarray(ends);pred=np.full(len(y),np.nan);choices=[]
    for outer,test in walk_forward(len(y),initial,test_size,window):
        train=outer[ends[outer]<test[0]]
        inner_cut=train[-1]-19
        fit=train[ends[train]<inner_cut];valid=train[(train>=inner_cut)&(ends[train]<test[0])]
        if len(fit)<10 or len(valid)<2: raise ValueError('Ventana interna insuficiente')
        losses=[]
        for a in alphas:
            model=Ridge(alpha=a).fit(x[fit],y[fit]);losses.append(np.mean((model.predict(x[valid])-y[valid])**2))
        best=alphas[int(np.argmin(losses))];choices.append(best)
        pred[test]=Ridge(alpha=best).fit(x[train],y[train]).predict(x[test])
    return pred,choices
