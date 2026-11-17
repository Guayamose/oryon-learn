"""Lorenz-96 y evolución tangente con RK4 y QR periódico."""
import numpy as np


def lorenz96(x, forcing=8.0):
    x=np.asarray(x,dtype=float)
    if x.ndim!=1 or len(x)<4:
        raise ValueError('Lorenz-96 requiere al menos cuatro variables')
    return (np.roll(x,-1)-np.roll(x,2))*np.roll(x,1)-x+forcing


def jacobian96(x, forcing=8.0):
    x=np.asarray(x,dtype=float); n=len(x)
    if x.ndim!=1 or n<4: raise ValueError('Lorenz-96 requiere al menos cuatro variables')
    i=np.arange(n); J=-np.eye(n)
    J[i,(i+1)%n]+=x[(i-1)%n]
    J[i,(i-2)%n]-=x[(i-1)%n]
    J[i,(i-1)%n]+=x[(i+1)%n]-x[(i-2)%n]
    return J


def rk4_tangent(f,jac,x,Q,dt):
    """Integra x'=f(x), Q'=Df(x)Q con etapas coherentes."""
    def rhs(y,V): return f(y),jac(y)@V
    a,A=rhs(x,Q); b,B=rhs(x+dt*a/2,Q+dt*A/2)
    c,C=rhs(x+dt*b/2,Q+dt*B/2); d,D=rhs(x+dt*c,Q+dt*C)
    return x+dt*(a+2*b+2*c+d)/6, Q+dt*(A+2*B+2*C+D)/6


def lyapunov_spectrum(f,jac,x0,dt,n_steps,qr_every=5,burn_steps=0):
    """Exponentes finitos por QR; burn-in se descarta y no acumula exponente."""
    x=np.asarray(x0,dtype=float).copy()
    if x.ndim!=1 or not np.all(np.isfinite(x)) or dt<=0 or n_steps<=0 or qr_every<1 or burn_steps<0:
        raise ValueError('parámetros inválidos')
    n=len(x); Q=np.eye(n)
    for _ in range(burn_steps):
        x,Q=rk4_tangent(f,jac,x,Q,dt);Q,_=np.linalg.qr(Q)
    Q=np.eye(n); sums=np.zeros(n)
    for i in range(n_steps):
        x,Q=rk4_tangent(f,jac,x,Q,dt)
        if (i+1)%qr_every==0 or i+1==n_steps:
            Q,R=np.linalg.qr(Q); diagonal=np.abs(np.diag(R))
            if np.any(diagonal==0): raise FloatingPointError('base tangente singular')
            sums+=np.log(diagonal)
    return sums/(n_steps*dt)


def kaplan_yorke(exponents):
    """Interpolación Kaplan-Yorke de exponentes ordenados de mayor a menor."""
    lam=np.sort(np.asarray(exponents,dtype=float))[::-1]
    if not len(lam) or not np.all(np.isfinite(lam)): raise ValueError('espectro inválido')
    sums=np.cumsum(lam); nonnegative=np.flatnonzero(sums>=0)
    if not len(nonnegative): return 0.0
    j=int(nonnegative[-1])+1
    return float(j if j==len(lam) else j+sums[j-1]/abs(lam[j]))
