"""RQMC y opción asiática: réplicas independientes y puente browniano."""
import numpy as np
from scipy.special import ndtri
from scipy.stats import qmc

def asian_qmc(n=512,replicas=12,steps=64):
    """Resultados por réplica para mismo modelo GBM bajo orden secuencial/puente."""
    if n<2 or (n&(n-1)) or replicas<2:raise ValueError('n potencia de dos y al menos dos réplicas')
    out={'mc':[],'sequential':[],'bridge':[]};T=1.;r=.03;sigma=.2
    for seed in range(replicas):
        rng=np.random.default_rng(1000+seed);u_mc=rng.random((n,steps))
        sob=qmc.Sobol(steps,scramble=True,seed=2000+seed).random_base2(int(np.log2(n)))
        for name,u,bridge in [('mc',u_mc,False),('sequential',sob,False),('bridge',sob,True)]:
            z=ndtri(np.clip(u,np.finfo(float).eps,1-np.finfo(float).eps))
            W=brownian_paths(z,T,bridge);t=np.arange(1,steps+1)*T/steps
            path=100*np.exp((r-sigma*sigma/2)*t+sigma*W)
            payoff=np.exp(-r*T)*np.maximum(path.mean(axis=1)-100,0)
            out[name].append(float(payoff.mean()))
    return out

def convergence_experiment(d,kind,m=8,replicas=16,seed=42):
    """Error absoluto QMC, RMSE MC y RQMC; valor exacto conocido."""
    n=2**m
    if kind=='effective':
        def f(x):return np.exp(-np.sum(x[:,:2],axis=1)/2)
        truth=(2*(1-np.exp(-.5)))**2
    elif kind=='smooth':
        def f(x):return np.exp(-np.sum(x,axis=1)/d)
        truth=(d*(1-np.exp(-1/d)))**d
    elif kind=='indicator':
        def f(x):return (np.sum(x,axis=1)<d/2).astype(float)
        truth=.5
    else:raise ValueError('tipo desconocido')
    det=qmc.Sobol(d,scramble=False).random_base2(m)
    Q=float(abs(f(det).mean()-truth));mc=[];rq=[]
    for j in range(replicas):
        x=np.random.default_rng(seed+j).random((n,d))
        s=qmc.Sobol(d,scramble=True,seed=seed+j).random_base2(m)
        mc.append(float(f(x).mean()));rq.append(float(f(s).mean()))
    return Q,float(np.sqrt(np.mean((np.array(mc)-truth)**2))),float(np.sqrt(np.mean((np.array(rq)-truth)**2)))
