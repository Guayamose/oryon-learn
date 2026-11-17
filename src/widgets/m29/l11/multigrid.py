"""Ciclo V geométrico 2D para -Δu=f y frontera Dirichlet homogénea."""
import numpy as np

def apply_A(u,h):
    z=np.pad(u,1)
    return (4*u-z[1:-1,:-2]-z[1:-1,2:]-z[:-2,1:-1]-z[2:,1:-1])/h**2

def jacobi(u,f,h,steps=3,omega=2/3):
    for _ in range(steps):u=u+omega*(h*h/4)*(f-apply_A(u,h))
    return u

def restrict(r):
    z=np.pad(r,1)
    return (4*z[2:-1:2,2:-1:2]+2*(z[1:-2:2,2:-1:2]+z[3::2,2:-1:2]+z[2:-1:2,1:-2:2]+z[2:-1:2,3::2])
            +z[1:-2:2,1:-2:2]+z[1:-2:2,3::2]+z[3::2,1:-2:2]+z[3::2,3::2])/16

def prolong(c):
    n=2*c.shape[0]+1;z=np.zeros((n+2,n+2));z[2:-1:2,2:-1:2]=c
    z[1:-1:2,2:-1:2]=(z[:-2:2,2:-1:2]+z[2::2,2:-1:2])/2
    z[1:-1,1:-1:2]=(z[1:-1,:-2:2]+z[1:-1,2::2])/2
    return z[1:-1,1:-1]

def v_cycle(u,f,h,levels=None):
    """V: tres Jacobi pre y post, solución exacta en la malla gruesa."""
    u=np.asarray(u,dtype=float);f=np.asarray(f,dtype=float);n=u.shape[0]
    if u.shape!=(n,n) or f.shape!=u.shape or n<1 or ((n+1)&n)!=0:raise ValueError('n debe ser 2^k−1 y malla cuadrada')
    if levels is None:levels=int(np.log2(n+1))
    if levels<1:raise ValueError('niveles inválidos')
    if n==1 or levels==1:
        # Resuelve exactamente el nivel final incluso si levels corta antes de n=1.
        from scipy.sparse import diags,eye,kron
        from scipy.sparse.linalg import spsolve
        D=diags([-np.ones(n-1),2*np.ones(n),-np.ones(n-1)],[-1,0,1],shape=(n,n))
        A=(kron(eye(n),D)+kron(D,eye(n)))/h**2
        return spsolve(A.tocsr(),f.ravel()).reshape(n,n)
    u=jacobi(u,f,h);r=f-apply_A(u,h);coarse=restrict(r)
    e=v_cycle(np.zeros_like(coarse),coarse,2*h,levels-1)
    return jacobi(u+prolong(e),f,h)
