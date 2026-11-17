"""Herramientas didácticas para construir carteras con datos anteriores al corte."""
import numpy as np
import cvxpy as cp

def ledoit_wolf_identity(returns):
    x=np.asarray(returns,float)
    if x.ndim!=2 or x.shape[0]<2 or x.shape[1]<2 or not np.isfinite(x).all(): raise ValueError('Panel inválido')
    x=x-x.mean(axis=0);n,p=x.shape;sample=x.T@x/n;mu=np.trace(sample)/p
    target=mu*np.eye(p);delta=np.sum((sample-target)**2)
    beta=sum(np.sum((np.outer(row,row)-sample)**2) for row in x)/(n*n)
    shrink=0. if delta<=1e-30 else float(np.clip(beta/delta,0,1))
    return (1-shrink)*sample+shrink*target,shrink

def minvar(cov):
    p=len(cov); one=np.ones(p); z=np.linalg.solve(cov,one)
    return z/(one@z)

def risk_parity(cov):
    cov=np.asarray(cov,float);p=len(cov)
    if np.linalg.eigvalsh(cov).min()<=0: raise ValueError('Covarianza debe ser positiva definida')
    x=cp.Variable(p,pos=True)
    problem=cp.Problem(cp.Minimize(.5*cp.quad_form(x,cov)-cp.sum(cp.log(x))/p))
    problem.solve(solver='CLARABEL')
    if problem.status not in ('optimal','optimal_inaccurate'): raise ValueError('No converge')
    w=np.asarray(x.value).ravel();w/=w.sum()
    return w

def constrained(mu,cov,previous,beta,sector,cap=.25,risk_aversion=2.,turnover_penalty=.001):
    mu=np.asarray(mu,float);p=len(mu);w=cp.Variable(p)
    obj=cp.Maximize(mu@w-risk_aversion*cp.quad_form(w,cov)-turnover_penalty*cp.norm1(w-previous))
    cons=[cp.sum(w)==0,beta@w==0,sector@w==0,cp.norm1(w)<=1,w<=cap,w>=-cap]
    problem=cp.Problem(obj,cons);problem.solve(solver='CLARABEL')
    if problem.status not in ('optimal','optimal_inaccurate'): raise ValueError('Problema sin solución')
    return np.asarray(w.value).ravel()

def ewma_weights(returns,target=.10,decay=.94,max_leverage=2.,initial=.01):
    r=np.asarray(returns,float); variance=initial**2;out=[]
    for value in r:
        out.append(min(max_leverage,target/(np.sqrt(252)*np.sqrt(variance))))
        variance=decay*variance+(1-decay)*value**2
    return np.array(out)
