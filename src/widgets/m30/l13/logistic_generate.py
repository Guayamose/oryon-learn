"""Experimentos reproducibles de influencia, TracIn y TRAK en logística convexa.
Uso: python logistic_generate.py --output logistic-data.json
TRAK usa gradientes exactos del margen, proyección reducida y cuatro modelos de
subconjuntos; no pretende reproducir presupuestos del artículo a gran escala.
"""
import argparse,json
from pathlib import Path
import numpy as np
from scipy.special import expit
from scipy.stats import spearmanr

p=argparse.ArgumentParser();p.add_argument('--output',required=True);args=p.parse_args()
rng=np.random.default_rng(51);n=80;lam=.15
raw=rng.normal(size=(n,2)); X=np.c_[raw,np.ones(n)]
y=(raw[:,0]+.8*raw[:,1]+rng.normal(scale=.5,size=n)>0).astype(float)
flips=rng.choice(n,size=4,replace=False);y[flips]=1-y[flips]
def grad_loss(theta,A,t):return (expit(A@theta)-t)[:,None]*A
def fit(A,t,lam=lam):
    theta=np.zeros(A.shape[1])
    for _ in range(40):
        p=expit(A@theta);g=A.T@(p-t)/len(A)+lam*theta
        H=(A.T*(p*(1-p)))@A/len(A)+lam*np.eye(A.shape[1])
        step=np.linalg.solve(H,g);theta-=step
        if np.linalg.norm(step)<1e-11:break
    return theta
theta=fit(X,y);p=expit(X@theta);H=(X.T*(p*(1-p)))@X/n+lam*np.eye(3)
grads=grad_loss(theta,X,y);loo=[]
for i in range(n):
    keep=np.arange(n)!=i;loo.append(fit(X[keep],y[keep]).tolist())
variants={}
for regularization in (.02,.15,1.):
    th=fit(X,y,regularization);pr=expit(X@th)
    h=(X.T*(pr*(1-pr)))@X/n+regularization*np.eye(3)
    removed=[]
    for i in range(n):
        keep=np.arange(n)!=i;removed.append(fit(X[keep],y[keep],regularization).tolist())
    variants[str(regularization)]={'theta':th.tolist(),'Hinv':np.linalg.inv(h).tolist(),
        'grads':grad_loss(th,X,y).tolist(),'loo':removed}
checkpoints=[];t=np.zeros(3);rate=.15
for step in range(201):
    if step%20==0:checkpoints.append(t.tolist())
    t-=rate*(grad_loss(t,X,y).mean(axis=0)+lam*t)
test=np.array([1.2,.4,1.]); label=1.
gt=(expit(test@theta)-label)*test
upweight=-(grads@np.linalg.solve(H,gt))
delete_approx=(grads+lam*theta)@np.linalg.solve(H,gt)/(n-1)
auto=np.einsum('ij,ij->i',grads,np.linalg.solve(H,grads.T).T)
tracin=np.zeros(n)
for t in checkpoints:
    t=np.array(t);gt=(expit(test@t)-label)*test
    tracin+=rate*(grad_loss(t,X,y)@gt)

# LDS: 48 subconjuntos de tamaño fijo, modelos reentrenados desde cero.
subsets=[];truth=[]
for _ in range(48):
    chosen=rng.choice(n,size=n//2,replace=False);mask=np.zeros(n);mask[chosen]=1
    subsets.append(mask);truth.append(float(test@fit(X[chosen],y[chosen])))
subsets=np.array(subsets);truth=np.array(truth)
# Cambio de salida al incluir un dato: primera derivada en eps, orientada al logit.
influence=-(grads@np.linalg.solve(H,test))
trace_out=np.zeros(n)
for t in checkpoints:
    trace_out-=rate*(grad_loss(np.array(t),X,y)@test)
Q=[];projected_scores=[]
for k in range(4):
    idx=rng.choice(n,size=n//2,replace=False);tk=fit(X[idx],y[idx]);sign=2*y-1
    P=rng.normal(size=(3,2))/np.sqrt(2);Phi=(sign[:,None]*X)@P
    target=test@P
    projected_scores.append(Phi@np.linalg.solve(Phi.T@Phi+1e-5*np.eye(2),target))
    Q.append(1-expit(sign*(X@tk)))
scores={'influencia':influence,'tracin':trace_out}
for count in range(1,5):
    scores[f'trak{count}']=np.mean(projected_scores[:count],axis=0)*np.mean(Q[:count],axis=0)
lds={name:{'pred':(subsets@s).tolist(),'rho':float(spearmanr(subsets@s,truth).statistic)} for name,s in scores.items()}
payload={'X':X.tolist(),'y':y.tolist(),'flips':flips.tolist(),'theta':theta.tolist(),'H':H.tolist(),'variants':variants,
         'grads':grads.tolist(),'loo':loo,'lambda':lam,'checkpoints':checkpoints,'rate':rate,
         'test':test.tolist(),'test_label':label,'upweight_loss':upweight.tolist(),
         'delete_approx':delete_approx.tolist(),'self_influence':auto.tolist(),'lds':lds,'truth':truth.tolist()}
Path(args.output).write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('flips',flips,'top-8 self-influence',np.argsort(-auto)[:8])
print('LDS', {name:round(v['rho'],4) for name,v in lds.items()})
