"""Continuación por pseudolongitud con predictor tangente y corrector de Newton."""
import numpy as np

def pseudo_arclength(F,J,x0,lam0,ds,n,tol=1e-10,max_iter=12):
    """J(x,lam) devuelve (F_x,F_lambda); n pasos, con error explícito si falla Newton."""
    x=np.atleast_1d(np.asarray(x0,dtype=float)); z=np.r_[x,float(lam0)]
    if ds<=0 or n<0 or np.linalg.norm(F(x,lam0))>tol: raise ValueError('punto inicial o paso inválido')
    def tangent(point,previous=None):
        xx,ll=point[:-1],point[-1];A,b=J(xx,ll)
        _,_,V=np.linalg.svd(np.column_stack((A,np.asarray(b).reshape(-1))))
        t=V[-1];
        if previous is None and t[0]<0: t=-t
        if previous is not None and np.dot(t,previous)<0: t=-t
        return t
    t=tangent(z);branch=[z.copy()]
    for _ in range(n):
        pred=z+ds*t; q=pred.copy()
        for iteration in range(max_iter):
            f=np.asarray(F(q[:-1],q[-1]),dtype=float).reshape(-1)
            residual=np.r_[f,np.dot(t,q-pred)]
            if np.linalg.norm(residual,np.inf)<tol: break
            A,b=J(q[:-1],q[-1]); aug=np.vstack((np.column_stack((A,np.asarray(b).reshape(-1))),t))
            q-=np.linalg.solve(aug,residual)
        else: raise RuntimeError('Newton no convergió; reduce el paso')
        t=tangent(q,t);z=q;branch.append(z.copy())
    return np.asarray(branch)

def cubic(x,lam): return np.array([x[0]**3-x[0]+lam])
def cubic_jac(x,lam): return np.array([[3*x[0]**2-1]]),np.array([1.])

def cstr(x,lam):
    theta=x[0];q=.1*np.exp(12*theta/(12+theta))
    return np.array([lam-theta+10*q/(1+q)])

def cstr_jac(x,lam):
    theta=x[0];q=.1*np.exp(12*theta/(12+theta))
    return np.array([[-1+10*q/(1+q)**2*144/(12+theta)**2]]),np.array([1.])

def brusselator(x,A,B):
    u,v=x
    return np.array([A-(B+1)*u+u*u*v,B*u-u*u*v])

def brusselator_jac(x,A,B):
    u,v=x
    return np.array([[-(B+1)+2*u*v,u*u],[B-2*u*v,-u*u]])
