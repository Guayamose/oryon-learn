"""Calibración escalar por EKI y adjunto discreto de Lorenz-96."""
import time
import numpy as np
from scipy.optimize import minimize


def f96(x,F):
    return (np.roll(x,-1,axis=0)-np.roll(x,2,axis=0))*np.roll(x,1,axis=0)-x+F


def f96_transpose(x,w):
    b=np.roll(x,1)*w
    return np.roll((np.roll(x,-1)-np.roll(x,2))*w,-1)+np.roll(b,1)-np.roll(b,-2)-w


def step_force(x,F,dt):
    a=f96(x,F);s2=x+dt*a/2;b=f96(s2,F)
    s3=x+dt*b/2;c=f96(s3,F);s4=x+dt*c;d=f96(s4,F)
    return x+dt*(a+2*b+2*c+d)/6,(x,s2,s3,s4)


def adjoint_force(cache,w,dt):
    x,s2,s3,s4=cache
    bx=w.copy();b1=dt*w/6;b2=dt*w/3;b3=dt*w/3;b4=dt*w/6
    gf=np.sum(b4);v=f96_transpose(s4,b4);bx+=v;b3+=dt*v
    gf+=np.sum(b3);v=f96_transpose(s3,b3);bx+=v;b2+=dt*v/2
    gf+=np.sum(b2);v=f96_transpose(s2,b2);bx+=v;b1+=dt*v/2
    gf+=np.sum(b1);bx+=f96_transpose(x,b1)
    return bx,gf


def forward_force(x0,F,steps=25,dt=.03):
    x=np.array(x0,float);caches=[]
    for _ in range(steps):
        x,c=step_force(x,F,dt);caches.append(c)
    return x,caches


def calibration_data(seed=88):
    rng=np.random.default_rng(seed);x0=8+rng.normal(0,1,20)
    ids=np.arange(0,20,2);true_F=8.5;noise=.15
    state,_=forward_force(x0,true_F)
    y=state[ids]+rng.normal(0,noise,len(ids))
    return x0,ids,y,noise,true_F


def force_cost(F,x0,ids,y,noise,prior_mean=7.,prior_sd=1.):
    state,caches=forward_force(x0,float(F));res=(state[ids]-y)/noise
    value=.5*res@res+.5*((F-prior_mean)/prior_sd)**2
    adj=np.zeros(len(x0));adj[ids]=res/noise;grad=(F-prior_mean)/prior_sd**2
    for cache in reversed(caches):
        adj,g=adjoint_force(cache,adj,.03);grad+=g
    return float(value),float(grad)


def calibrate_eki(seed=94,N=30,iterations=20):
    x0,ids,y,noise,true_F=calibration_data();rng=np.random.default_rng(seed)
    E=rng.normal(7,1,N);trajectory=[E.copy()];evaluations=0
    start=time.perf_counter()
    for _ in range(iterations):
        states=np.repeat(x0[:,None],N,axis=1)
        for _ in range(25):states,_=step_force(states,E,.03)
        G=states[ids];e=E-E.mean();A=G-G.mean(axis=1,keepdims=True)
        cross=e@A.T/(N-1);cov=A@A.T/(N-1)+iterations*noise**2*np.eye(len(ids))
        gain=np.linalg.solve(cov,cross)
        pert=rng.normal(0,noise*np.sqrt(iterations),(len(ids),N))
        E=E+gain@(y[:,None]+pert-G);trajectory.append(E.copy());evaluations+=N
    elapsed_eki=time.perf_counter()-start
    calls=[0]
    def objective(z):
        calls[0]+=1;v,g=force_cost(z[0],x0,ids,y,noise);return v,np.array([g])
    start=time.perf_counter()
    result=minimize(objective,np.array([7.]),jac=True,method='L-BFGS-B')
    elapsed_adj=time.perf_counter()-start
    return {'truth':true_F,'eki_mean':E.mean(),'eki_sd':E.std(ddof=1),
            'adjoint_map':result.x[0],'adjoint_success':result.success,
            'eki_forwards':evaluations,'adjoint_forwards':calls[0],
            'eki_seconds':elapsed_eki,'adjoint_seconds':elapsed_adj,
            'trajectory':np.array(trajectory)}
