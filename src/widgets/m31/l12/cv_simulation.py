"""Simula experimentos sobre datos sintéticos; no es un benchmark real."""
import numpy as np
from scipy.stats import t
from sklearn.datasets import make_classification
from sklearn.model_selection import KFold, ShuffleSplit
from sklearn.tree import DecisionTreeClassifier
from comparisons import five_by_two, corrected_t

def score_diff(X,y,train,test,seed,alternative):
    a=DecisionTreeClassifier(max_depth=3,max_features='sqrt',random_state=seed)
    b=DecisionTreeClassifier(max_depth=5 if alternative else 3,max_features='sqrt',random_state=seed+10000)
    a.fit(X[train],y[train]);b.fit(X[train],y[train])
    return b.score(X[test],y[test])-a.score(X[test],y[test])

def one_experiment(n,k,seed,alternative=False):
    X,y=make_classification(n_samples=n,n_features=8,n_informative=4,n_redundant=0,
                             class_sep=1,random_state=seed)
    cv=KFold(k,shuffle=True,random_state=seed+3)
    fold=np.array([score_diff(X,y,tr,te,seed+10*i,alternative) for i,(tr,te) in enumerate(cv.split(X))])
    sd=fold.std(ddof=1); p_naive=float(2*t.sf(abs(fold.mean()/(sd/np.sqrt(k))),k-1)) if sd else 1.
    splitter=ShuffleSplit(n_splits=5,test_size=.5,random_state=seed+7)
    pairs=[]
    for i,(tr,te) in enumerate(splitter.split(X)):
        pairs.append([score_diff(X,y,tr,te,seed+20*i,alternative),score_diff(X,y,te,tr,seed+20*i+1,alternative)])
    p5,pf=five_by_two(pairs)
    splitter=ShuffleSplit(n_splits=10,test_size=.1,random_state=seed+11)
    ds=np.array([score_diff(X,y,tr,te,seed+30*i,alternative) for i,(tr,te) in enumerate(splitter.split(X))])
    pc=corrected_t(ds,n-int(np.ceil(.1*n)),int(np.ceil(.1*n)))
    return np.array([p_naive,p5,pf,pc])

def simulation(n,k,reps=100,alternative=False):
    rows=np.array([one_experiment(n,k,1000+i,alternative) for i in range(reps)])
    valid=np.isfinite(rows);return np.sum((rows<.05)&valid,axis=0)/np.maximum(valid.sum(axis=0),1), valid.sum(axis=0)

if __name__=='__main__':
    for n in (120,300):
        for k in (5,10):
            for alternative in (False,True):
                rates,valid=simulation(n,k,100,alternative)
                print(n,k,'alternativa' if alternative else 'nula',rates,'válidos',valid,flush=True)
