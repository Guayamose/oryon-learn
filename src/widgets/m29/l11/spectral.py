"""Colocación Chebyshev y Kuramoto-Sivashinsky por ETDRK4."""
import numpy as np

def cheb(N):
    if N<0:raise ValueError('N no negativo')
    if N==0:return np.array([1.]),np.zeros((1,1))
    x=np.cos(np.pi*np.arange(N+1)/N)
    c=np.ones(N+1);c[[0,-1]]=2;c*=(-1.)**np.arange(N+1)
    dx=x[:,None]-x[None,:]
    D=(c[:,None]/c[None,:])/(dx+np.eye(N+1))
    D-=np.diag(D.sum(axis=1))
    return x,D

def ks_etdrk4(n=64,length=32*np.pi,dt=.25,steps=400,dealias=True,save_every=10):
    """u_t=-u*u_x-u_xx-u_xxxx, periódico; filtro estricto de dos tercios."""
    if n%2 or n<8 or length<=0 or dt<=0:raise ValueError('parámetros inválidos')
    x=length*np.arange(n)/n;k=2*np.pi*np.fft.fftfreq(n,d=length/n)
    k[n//2]=0 # derivada impar en Nyquist
    linear=k*k-k**4;linear[n//2]=-(np.pi*n/length)**4+(np.pi*n/length)**2
    E=np.exp(dt*linear);E2=np.exp(dt*linear/2)
    roots=np.exp(1j*np.pi*(np.arange(1,33)-.5)/32)
    LR=dt*linear[:,None]+roots[None,:]
    Q=dt*np.real(np.mean((np.exp(LR/2)-1)/LR,axis=1))
    f1=dt*np.real(np.mean((-4-LR+np.exp(LR)*(4-3*LR+LR**2))/LR**3,axis=1))
    f2=dt*np.real(np.mean((2+LR+np.exp(LR)*(-2+LR))/LR**3,axis=1))
    f3=dt*np.real(np.mean((-4-3*LR-LR**2+np.exp(LR)*(4-LR))/LR**3,axis=1))
    modes=np.fft.fftfreq(n)*n;mask=np.abs(modes)<n/3 if dealias else np.ones(n,dtype=bool);mask[n//2]=False
    v=np.fft.fft(np.cos(2*np.pi*x/length)*(1+np.sin(2*np.pi*x/length)))*mask
    def nonlinear(v):
        v=v*mask;u=np.fft.ifft(v).real
        return (-.5j*k*np.fft.fft(u*u))*mask
    history=[np.fft.ifft(v).real.copy()];times=[0.]
    for step in range(1,steps+1):
        Nv=nonlinear(v);a=E2*v+Q*Nv;Na=nonlinear(a);b=E2*v+Q*Na;Nb=nonlinear(b)
        c=E2*a+Q*(2*Nb-Nv);Nc=nonlinear(c)
        v=(E*v+f1*Nv+2*f2*(Na+Nb)+f3*Nc)*mask
        if step%save_every==0:history.append(np.fft.ifft(v).real.copy());times.append(step*dt)
    return x,np.array(times),np.array(history),v
