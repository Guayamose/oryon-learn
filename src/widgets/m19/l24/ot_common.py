"""Acoplamientos 2D y red de velocidades para OT-CFM."""
import numpy as np
from scipy.special import logsumexp
from scipy.optimize import linear_sum_assignment

CENTERS=np.array([[-1.5,-.4],[-.4,1.4],[1.5,.4],[.4,-1.4]])
def target(rng,n):
    return CENTERS[rng.integers(0,4,n)]+.25*rng.normal(size=(n,2))

def sinkhorn(cost,eps,iters):
    if eps<=0 or cost.ndim!=2:raise ValueError('Coste o regularización inválidos')
    n,m=cost.shape; loga=-np.log(n);logb=-np.log(m)
    logk=-cost/eps;u=np.zeros(n);v=np.zeros(m)
    for _ in range(iters):
        u=loga-logsumexp(logk+v[None,:],axis=1)
        v=logb-logsumexp(logk+u[:,None],axis=0)
    return np.exp(logk+u[:,None]+v[None,:])

def cost_matrix(a,b):return ((a[:,None,:]-b[None,:,:])**2).sum(axis=2)

sinkhorn_residuals=[]
def pair(x,y,kind,rng):
    cost=cost_matrix(x,y)
    if kind=='independent':return y[rng.permutation(len(y))],None
    if kind=='exact':
        rows,cols=linear_sum_assignment(cost)
        assert np.array_equal(rows,np.arange(len(x)))
        return y[cols],None
    if kind=='sinkhorn':
        plan=sinkhorn(cost,.6,20)
        # La convergencia finita es aproximada; normalizar filas para muestrear
        # puede alterar la marginal de columnas incluso en esperanza.
        probs=plan/plan.sum(axis=1,keepdims=True)
        sinkhorn_residuals.append(float(np.max(np.abs(probs.mean(axis=0)-1/len(y)))))
        indices=(rng.random(len(x))[:,None]>np.cumsum(probs,axis=1)).sum(axis=1)
        indices=np.minimum(indices,len(y)-1)
        return y[indices],plan
    raise ValueError('Acoplamiento desconocido')

def initialize(seed):
    r=np.random.default_rng(seed);d=32
    return [r.normal(scale=np.sqrt(1/3),size=(3,d)),np.zeros(d),
            r.normal(scale=np.sqrt(1/d),size=(d,d)),np.zeros(d),
            r.normal(scale=np.sqrt(1/d),size=(d,2)),np.zeros(2)]

def forward(x,t,params):
    inp=np.concatenate((x,2*t-1),axis=1)
    h1=np.tanh(inp@params[0]+params[1]);h2=np.tanh(h1@params[2]+params[3])
    return h2@params[4]+params[5],(inp,h1,h2)

def gradient(x,t,y,params):
    out,(inp,h1,h2)=forward(x,t,params);error=out-y
    d=2*error/error.size; w3=h2.T@d;b3=d.sum(0)
    d=(d@params[4].T)*(1-h2*h2);w2=h1.T@d;b2=d.sum(0)
    d=(d@params[2].T)*(1-h1*h1)
    return np.mean(error**2),[inp.T@d,d.sum(0),w2,b2,w3,b3]

def train(kind,seed,steps=350,pairs=None):
    rng=np.random.default_rng(seed);params=initialize(2410)
    moments=[np.zeros_like(p) for p in params];squares=[np.zeros_like(p) for p in params]
    losses=[]
    for step in range(1,steps+1):
        if pairs is None:
            a=rng.normal(size=(32,2));b=target(rng,32);b,_=pair(a,b,kind,rng)
        else:
            idx=rng.integers(0,len(pairs[0]),size=32);a=pairs[0][idx];b=pairs[1][idx]
        t=rng.random((32,1));x=(1-t)*a+t*b
        loss,grads=gradient(x,t,b-a,params)
        for j,(p,g) in enumerate(zip(params,grads)):
            moments[j]=.9*moments[j]+.1*g;squares[j]=.999*squares[j]+.001*g*g
            p-=.003*(moments[j]/(1-.9**step))/(np.sqrt(squares[j]/(1-.999**step))+1e-8)
        if step%50==0:losses.append(float(loss))
    return params,losses

def solve(model,initial,steps,method='euler',track=False):
    x=initial.copy();dt=1/steps;path=[x.copy()]
    for k in range(steps):
        t=k*dt;v=forward(x,np.full((len(x),1),t),model)[0]
        if method=='midpoint':v=forward(x+.5*dt*v,np.full((len(x),1),t+.5*dt),model)[0]
        elif method!='euler':raise ValueError('Método inválido')
        x=x+dt*v
        if track:path.append(x.copy())
    return (x,np.stack(path)) if track else x

def sliced_w1(a,b):
    angles=np.arange(32)*np.pi/32
    directions=np.stack((np.cos(angles),np.sin(angles)),axis=0)
    return np.mean(np.abs(np.sort(a@directions,axis=0)-np.sort(b@directions,axis=0)))

rng=np.random.default_rng(2401);a=rng.normal(size=(32,2));b=target(rng,32);C=cost_matrix(a,b)
plan=sinkhorn(C,.6,250)
rowerr=np.max(np.abs(plan.sum(1)-1/32));colerr=np.max(np.abs(plan.sum(0)-1/32))
assert rowerr<1e-8 and colerr<1e-8
ind,_=pair(a,b,'independent',rng);opt,_=pair(a,b,'exact',rng)
optcost=np.mean(((a-opt)**2).sum(1));indcost=np.mean(((a-ind)**2).sum(1));softcost=(plan*C).sum()
assert optcost<=indcost+1e-12 and optcost<=softcost+1e-8
print(f'Sinkhorn: error filas {rowerr:.2e}, columnas {colerr:.2e}; coste asignación/independiente/plan {optcost:.6f}/{indcost:.6f}/{softcost:.6f}')
