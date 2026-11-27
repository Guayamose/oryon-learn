"""Simulación 2PL, estimación alterna y evaluación en modelos no usados para ajustar ítems."""
import json
import numpy as np
from scipy.special import expit
from scipy.optimize import minimize

def generate(seed=1403):
    rng=np.random.default_rng(seed); n,m,nt=80,300,30
    theta=rng.normal(size=n+nt); a=np.exp(rng.normal(0,.35,m));b=rng.normal(0,1,m)
    prob=expit(a[None,:]*(theta[:,None]-b[None,:]))
    response=(rng.random(prob.shape)<prob).astype(float)
    return response[:n],response[n:],theta,prob[n:]

def fit_irt(Y,iterations=8):
    n,m=Y.shape;theta=np.log((Y.mean(axis=1)+.01)/(1.01-Y.mean(axis=1)));theta=(theta-theta.mean())/theta.std()
    loga=np.zeros(m);b=np.zeros(m);history=[]
    for it in range(iterations):
        def item(z):
            la=z[:m];bb=z[m:];aa=np.exp(la);eta=aa[None,:]*(theta[:,None]-bb[None,:]);diff=expit(eta)-Y
            loss=np.logaddexp(0,eta).sum()-(Y*eta).sum()+.5*(np.sum(la**2)+np.sum(bb**2))
            return loss,np.r_[np.sum(diff*eta,axis=0)+la,np.sum(-diff*aa[None,:],axis=0)+bb]
        fit=minimize(item,np.r_[loga,b],jac=True,method='L-BFGS-B',bounds=[(-2,2)]*m+[(-4,4)]*m,options={'maxiter':100})
        loga,b=fit.x[:m],fit.x[m:];a=np.exp(loga)
        def ability(t):
            eta=a[None,:]*(t[:,None]-b[None,:]); diff=expit(eta)-Y
            return np.logaddexp(0,eta).sum()-(Y*eta).sum()+.5*np.sum(t*t),np.sum(diff*a[None,:],axis=1)+t
        z=minimize(ability,theta,jac=True,method='L-BFGS-B',bounds=[(-4,4)]*n,options={'maxiter':100});theta=z.x
        mu,sd=theta.mean(),theta.std();theta=(theta-mu)/sd;b=(b-mu)/sd;loga=loga+np.log(sd)
        history.append([it+1,float(fit.fun),bool(fit.success),bool(z.success)])
    return theta,np.exp(loga),b,history

def infer_theta(Y,a,b,indices):
    aa=a[indices];bb=b[indices];yy=Y[:,indices];t=np.zeros(len(Y))
    for _ in range(20):
        p=expit(aa[None,:]*(t[:,None]-bb[None,:]))
        grad=np.sum((p-yy)*aa,axis=1)+t
        hess=np.sum(p*(1-p)*aa*aa,axis=1)+1
        t=np.clip(t-grad/hess,-4,4)
    return t

def evaluate(Y,a,b,true_prob,seed=1404):
    p0=expit(-a*b);info=a*a*p0*(1-p0);order=np.argsort(-info);rng=np.random.default_rng(seed);rows=[]
    for budget in (50,100,200):
        for mode in ('information','random'):
            for rep in range(1 if mode=='information' else 10):
                idx=order[:budget] if mode=='information' else rng.choice(len(a),budget,replace=False)
                theta=infer_theta(Y,a,b,idx);pred=expit(a[None,:]*(theta[:,None]-b[None,:])).mean(axis=1)
                rows.append({'budget':budget,'mode':mode,'rep':rep,'indices':idx.tolist(),'mae_observed':float(np.mean(np.abs(pred-Y.mean(axis=1)))),
                             'mae_expected':float(np.mean(np.abs(pred-true_prob.mean(axis=1))))})
    return rows,info

if __name__=='__main__':
    Y,test,theta,prob=generate();estimated,a,b,history=fit_irt(Y);rows,info=evaluate(test,a,b,prob)
    print('formas',Y.shape,test.shape,'iteraciones',history,flush=True)
    for mode in ('information','random'):
        for budget in (50,100,200):
            x=[r for r in rows if r['mode']==mode and r['budget']==budget]
            print(mode,budget,'MAE observado',np.mean([r['mae_observed'] for r in x]),'MAE esperado',np.mean([r['mae_expected'] for r in x]),flush=True)
    with open('irt_result.json','w',encoding='utf8') as f: json.dump({'a':a.tolist(),'b':b.tolist(),'information':info.tolist(),'results':rows,'history':history},f)
