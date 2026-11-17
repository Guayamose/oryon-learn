"""Posterior logística de l07, potenciada completa y muestreada con HMC."""
import numpy as np
from scipy.special import expit
def synthetic_data(seed=2026,n_train=40,n_test=2000):
    rng=np.random.default_rng(seed);true_w=np.array([-.4,1.4,-1.])
    def generate(n):
        X=np.column_stack((np.ones(n),rng.normal(size=(n,2))));y=rng.binomial(1,expit(X@true_w));return X,y
    X,y=generate(n_train);Xt,yt=generate(n_test);return X,y,Xt,yt
X,y,Xt,yt=synthetic_data();alpha=1.5
def leapfrog(grad,q,p,eps,L):
    q=q.copy();p=p.copy();p+=.5*eps*grad(q)
    for i in range(L):
        q+=eps*p
        if i<L-1:p+=eps*grad(q)
    p+=.5*eps*grad(q);return q,p
def sample(T,seed):
    rng=np.random.default_rng(seed);q=np.zeros(3);eps=.075*np.sqrt(T);out=[];accepted=0
    def logp(w):return (y@(X@w)-np.logaddexp(0,X@w).sum()-.5*alpha*(w@w))/T
    def grad(w):return (X.T@(y-expit(X@w))-alpha*w)/T
    for i in range(1100):
        p=rng.normal(size=3);qq,pp=leapfrog(grad,q,p,eps,8)
        delta=logp(qq)-logp(q)+.5*(p@p-pp@pp)
        if np.log(rng.random())<min(0,delta):q=qq;accepted+=i>=300
        if i>=300:out.append(q.copy())
    return np.array(out),accepted/800
for T in (.1,.2,.5,1.,2.):
    samples,acc=sample(T,100+int(10*T));p=expit(Xt@samples.T).mean(1);p=np.clip(p,1e-9,1-1e-9)
    print('T',T,'NLL',-np.mean(yt*np.log(p)+(1-yt)*np.log(1-p)),'aceptación',acc)
