"""BALD y entropía en un clasificador GP aproximado por partículas."""
import numpy as np
from scipy.special import expit
rng=np.random.default_rng(2026)
points=rng.uniform(-2,2,(70,2)); d=((points[:,None]-points[None,:])**2).sum(-1)
K=np.exp(-d/(2*.8**2))+1e-6*np.eye(len(points))
f=rng.normal(size=(3000,len(points)))@np.linalg.cholesky(K).T*2
flip=np.where(points[:,0]>.9,.5,0.)
p=flip+(1-2*flip)*expit(f)
true=expit(2*(points[:,1]-.6*np.sin(2*points[:,0])))
labels=rng.binomial(1,flip+(1-2*flip)*true)
def H(p):
    p=np.clip(p,1e-12,1-1e-12); return -p*np.log(p)-(1-p)*np.log(1-p)
for strategy in ('azar','entropia','bald'):
    w=np.ones(len(f))/len(f);chosen=[];r=np.random.default_rng(87)
    for _ in range(12):
        avg=w@p;score=H(avg) if strategy=='entropia' else H(avg)-w@H(p);score[chosen]=-np.inf
        i=int(r.choice([j for j in range(len(points)) if j not in chosen])) if strategy=='azar' else int(np.argmax(score))
        chosen.append(i);w*=p[:,i] if labels[i] else 1-p[:,i];w/=w.sum()
    print(strategy,'consultas ruidosas',sum(flip[chosen]>.0),'ESS final',round(1/(w@w),1))
