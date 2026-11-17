"""Laplaciano 2D y esquemas de calor con convenciones explícitas de malla."""
import numpy as np
from scipy.sparse import diags,eye,kron,csr_matrix
from scipy.sparse.linalg import spsolve,factorized

def laplacian_2d(nx,ny,hx,hy,bc='dirichlet'):
    """Devuelve Δh CSR; x varía más rápido. Neumann homogéneo con nodos fantasma.

    Dirichlet: nx×ny incógnitas interiores y valores exteriores cero.
    Neumann: nx×ny nodos incluidos ambos extremos, con derivada normal cero.
    """
    if nx<3 or ny<3 or hx<=0 or hy<=0 or bc not in ('dirichlet','neumann'): raise ValueError('malla o frontera inválida')
    def one(n,h):
        D=diags([np.ones(n-1),-2*np.ones(n),np.ones(n-1)],[-1,0,1],format='lil')
        if bc=='neumann':D[0,1]=2;D[-1,-2]=2
        return D.tocsr()/h**2
    Dx,Dy=one(nx,hx),one(ny,hy)
    return (kron(eye(ny,format='csr'),Dx,format='csr')+kron(Dy,eye(nx,format='csr'),format='csr')).tocsr()

def neumann_poisson(f,nx,ny,hx,hy,tol=1e-10):
    """Resuelve -Δh u=f con media trapezoidal cero y compatibilidad ponderada."""
    rhs=np.asarray(f,dtype=float).reshape(-1)
    if rhs.size!=nx*ny:raise ValueError('forma incompatible')
    wx=np.ones(nx);wx[[0,-1]]=.5;wy=np.ones(ny);wy[[0,-1]]=.5
    weights=np.outer(wy,wx).ravel();weights/=weights.sum()
    if abs(weights@rhs)>tol*max(1,np.max(np.abs(rhs))):raise ValueError('fuente incompatible con flujo nulo')
    A=(-laplacian_2d(nx,ny,hx,hy,'neumann')).tolil();A[0,:]=weights
    rhs=rhs.copy();rhs[0]=0.;return spsolve(A.tocsr(),rhs)

def heat_integrate(L,u0,kappa,dt,n_steps,method='explicit',rannacher=False):
    """Calor semidiscreto; Rannacher sustituye primer paso CN por dos IE de dt/2."""
    if kappa<0 or dt<=0 or n_steps<0 or method not in ('explicit','implicit','cn'):raise ValueError('parámetros inválidos')
    u=np.asarray(u0,dtype=float).copy();L=csr_matrix(L);I=eye(L.shape[0],format='csc')
    if L.shape!=(u.size,u.size):raise ValueError('forma incompatible')
    if rannacher and method!='cn':raise ValueError('arranque solo para CN')
    if method=='implicit':solve=factorized((I-dt*kappa*L).tocsc())
    if method=='cn':
        solve=factorized((I-.5*dt*kappa*L).tocsc());B=I+.5*dt*kappa*L
        if rannacher:half=factorized((I-.5*dt*kappa*L).tocsc())
    for step in range(n_steps):
        if method=='explicit':u=u+dt*kappa*(L@u)
        elif method=='implicit':u=solve(u)
        elif rannacher and step==0:u=half(half(u))
        else:u=solve(B@u)
    return u
