"""Asimilación variacional con Lorenz-96 y adjunto discreto de RK4."""
import numpy as np
from scipy.linalg import cho_factor, cho_solve
from scipy.optimize import minimize


def l96(x, forcing=8.):
    return (np.roll(x,-1)-np.roll(x,2))*np.roll(x,1)-x+forcing


def l96_tangent(x, v):
    return ((np.roll(x,-1)-np.roll(x,2))*np.roll(v,1)
            +np.roll(x,1)*(np.roll(v,-1)-np.roll(v,2))-v)


def l96_adjoint(x, w):
    a=np.roll(x,-1)-np.roll(x,2)
    b=np.roll(x,1)*w
    return np.roll(a*w,-1)+np.roll(b,1)-np.roll(b,-2)-w


def rk4_cache(x, dt):
    k1=l96(x)
    s2=x+dt*k1/2; k2=l96(s2)
    s3=x+dt*k2/2; k3=l96(s3)
    s4=x+dt*k3; k4=l96(s4)
    return x+dt*(k1+2*k2+2*k3+k4)/6, (x,s2,s3,s4)


def rk4_tangent(cache, v, dt):
    x,s2,s3,s4=cache
    dk1=l96_tangent(x,v)
    dk2=l96_tangent(s2,v+dt*dk1/2)
    dk3=l96_tangent(s3,v+dt*dk2/2)
    dk4=l96_tangent(s4,v+dt*dk3)
    return v+dt*(dk1+2*dk2+2*dk3+dk4)/6


def rk4_adjoint(cache, w, dt):
    x,s2,s3,s4=cache
    bx=w.copy()
    b1=dt*w/6; b2=dt*w/3; b3=dt*w/3; b4=dt*w/6
    bs4=l96_adjoint(s4,b4); bx+=bs4; b3+=dt*bs4
    bs3=l96_adjoint(s3,b3); bx+=bs3; b2+=dt*bs3/2
    bs2=l96_adjoint(s2,b2); bx+=bs2; b1+=dt*bs2/2
    bx+=l96_adjoint(x,b1)
    return bx


def propagate(x, steps, dt):
    states=[np.asarray(x,float).copy()]; caches=[]
    for _ in range(steps):
        nxt,cache=rk4_cache(states[-1],dt)
        states.append(nxt);caches.append(cache)
    return np.array(states),caches


def analysis_3d(xb, B, indices, y, variance):
    HB=B[indices,:]
    S=B[np.ix_(indices,indices)]+variance*np.eye(len(indices))
    return xb+HB.T@cho_solve(cho_factor(S,lower=True),y-xb[indices])


def cost_gradient(x0, xb, Bfactor, observations, dt):
    """observations: pares (paso, índices, valores, varianza)."""
    steps=max(t for t,_,_,_ in observations)
    states,caches=propagate(x0,steps,dt)
    diff=x0-xb
    bg=cho_solve(Bfactor,diff)
    value=.5*diff@bg
    injections=np.zeros_like(states)
    for t,idx,y,variance in observations:
        residual=states[t,idx]-y
        value+=.5*residual@residual/variance
        np.add.at(injections[t],idx,residual/variance)
    adj=injections[-1].copy()
    for t in range(steps-1,-1,-1):
        adj=rk4_adjoint(caches[t],adj,dt)+injections[t]
    return value,bg+adj


def analysis_4d(xb,B,observations,dt,maxiter=250):
    factor=cho_factor(B,lower=True)
    L=np.linalg.cholesky(B)
    def whitened(z):
        value,grad=cost_gradient(xb+L@z,xb,factor,observations,dt)
        return value,L.T@grad
    result=minimize(whitened,np.zeros(len(xb)),jac=True,method='L-BFGS-B',
                    options={'maxiter':maxiter,'ftol':1e-10})
    result.x=xb+L@result.x
    return result


def climatological_covariance(n=40,dt=.05,samples=600,seed=8):
    """Trayectoria larga sintética; B climatológica, no error de pronóstico."""
    rng=np.random.default_rng(seed);x=8+0.1*rng.normal(size=n)
    for _ in range(400):x,_=rk4_cache(x,dt)
    draws=[]
    for _ in range(samples):
        for _ in range(4):x,_=rk4_cache(x,dt)
        draws.append(x.copy())
    C=np.cov(np.array(draws),rowvar=False)
    # Regularización explícita para asegurar una matriz invertible.
    return C+0.1*np.eye(n)


class TwinExperiment:
    """Datos idénticos; análisis al final de cada ventana y pronóstico aparte."""
    def __init__(self,B,window=4,stride=4,noise=1.,dt=.05,seed=22):
        self.B=B;self.window=window;self.noise=noise;self.dt=dt
        self.rng=np.random.default_rng(seed);n=B.shape[0]
        self.truth=8+0.1*self.rng.normal(size=n)
        for _ in range(500):self.truth,_=rk4_cache(self.truth,dt)
        self.x3=self.truth+self.rng.normal(0,1,n);self.x4=self.x3.copy()
        self.indices=np.arange(0,n,stride);self.rows=[]

    def advance(self):
        B=self.B;dt=self.dt;window=self.window;idx=self.indices
        real,_=propagate(self.truth,window,dt)
        obs=[(t,idx,real[t,idx]+self.rng.normal(0,self.noise,len(idx)),self.noise**2)
             for t in range(1,window+1)]
        result=analysis_4d(self.x4,B,obs,dt)
        self.x4=propagate(result.x,window,dt)[0][-1]
        for _,ids,y,var in obs:
            self.x3,_=rk4_cache(self.x3,dt)
            self.x3=analysis_3d(self.x3,B,ids,y,var)
        self.truth=real[-1]
        rmse=lambda a,b:np.sqrt(np.mean((a-b)**2))
        future=propagate(self.truth,window,dt)[0][-1]
        row=(rmse(self.x3,self.truth),rmse(self.x4,self.truth),
             rmse(propagate(self.x3,window,dt)[0][-1],future),
             rmse(propagate(self.x4,window,dt)[0][-1],future),
             result.success,result.nit)
        self.rows.append(row)
        return row
