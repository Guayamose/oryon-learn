"""RAPS propio y MAPIE sobre logits de cifar100_train.py."""
import numpy as np
from scipy.optimize import minimize_scalar
from scipy.special import softmax,logsumexp
from sklearn.base import BaseEstimator,ClassifierMixin
from mapie.classification import SplitConformalClassifier
from crepes import ConformalClassifier
import mapie,crepes

d=np.load('cifar100_logits.npz');zc=d['cal'];yc=d['ycal'];zv=d['val'];yv=d['yval'];zt=d['test'];yt=d['ytest']
def loss(logT):
    z=zv/np.exp(logT);return float(np.mean(logsumexp(z,axis=1)-z[np.arange(len(yv)),yv]))
T=float(np.exp(minimize_scalar(loss,bounds=(-2,3),method='bounded').x))
def score(p,u,lam=.02,kreg=5):
    order=np.argsort(-p,axis=1,kind='stable');sp=np.take_along_axis(p,order,axis=1);prev=np.cumsum(sp,axis=1)-sp
    ranked=prev+u[:,None]*sp+lam*np.maximum(np.arange(1,p.shape[1]+1)[None,:]-kreg,0)
    out=np.empty_like(ranked);np.put_along_axis(out,order,ranked,axis=1);return out
def own(cal,y,test):
    rng=np.random.default_rng(30);sc=score(cal,rng.random(len(y)));k=int(np.ceil((len(y)+1)*.9));q=np.partition(sc[np.arange(len(y)),y],k-1)[k-1]
    st=score(test,rng.random(len(test)));own_sets=st<=q
    crepes_model=ConformalClassifier().fit(sc[np.arange(len(y)),y])
    crepes_sets=crepes_model.predict_set(st,confidence=.9,smoothing=False).astype(bool)
    return own_sets,crepes_sets
class FrozenProbs(ClassifierMixin,BaseEstimator):
    def __init__(self):self.classes_=np.arange(100);self.n_features_in_=100
    def fit(self,X,y):return self
    def predict_proba(self,X):return np.asarray(X)
    def predict(self,X):return np.asarray(X).argmax(1)
def report(name,sets):
    hit=sets[np.arange(len(yt)),yt];n=np.bincount(yt,minlength=100);coverage=np.bincount(yt,weights=hit,minlength=100)/np.maximum(n,1)
    print(name,'cobertura',hit.mean(),'tamaño medio',sets.sum(1).mean(),'por clase',np.round(coverage,3),'n por clase',n)
print('mapie',mapie.__version__,'crepes',crepes.__version__,'temperatura',T)
for name,temp in [('sin temperatura',1.),('con temperatura',T)]:
    cal=softmax(zc/temp,axis=1);test=softmax(zt/temp,axis=1)
    own_sets,crepes_sets=own(cal,yc,test);report(name+' RAPS propio',own_sets);report(name+' RAPS crepes',crepes_sets)
    print('fracción de decisiones distintas propio/crepes',np.mean(own_sets!=crepes_sets))
    # MAPIE selecciona parámetros RAPS en su propia subdivisión.
    cp=SplitConformalClassifier(FrozenProbs(),confidence_level=.9,conformity_score='raps',prefit=True,random_state=30)
    cp.conformalize(cal,yc);_,sets=cp.predict_set(test,conformity_score_params={'include_last_label':True})
    report(name+' RAPS MAPIE',sets[:,:,0])
