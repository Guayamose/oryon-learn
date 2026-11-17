"""Comparación reproducible P1/P2 con cuadratura y datos manufacturados."""
import numpy as np
from skfem import MeshTri,Basis,ElementTriP1,ElementTriP2,asm,condense,solve,LinearForm,Functional
from skfem.models.poisson import laplace

def exact(x,kind):
    if kind=='smooth':return np.sin(np.pi*x[0])*np.sin(np.pi*x[1])
    r=np.hypot(x[0],x[1]);theta=np.mod(np.arctan2(x[1],x[0])-np.pi/2,2*np.pi)
    return r**(2/3)*np.sin(2*theta/3)

def gradient(x,kind):
    if kind=='smooth':return np.array([np.pi*np.cos(np.pi*x[0])*np.sin(np.pi*x[1]),np.pi*np.sin(np.pi*x[0])*np.cos(np.pi*x[1])])
    r=np.hypot(x[0],x[1]);phi=np.arctan2(x[1],x[0]);theta=np.mod(phi-np.pi/2,2*np.pi);a=2/3
    dr=a*r**(a-1)*np.sin(a*theta);dt=a*r**(a-1)*np.cos(a*theta)
    return np.array([dr*np.cos(phi)-dt*np.sin(phi),dr*np.sin(phi)+dt*np.cos(phi)])

def experiment(kind,degree,level):
    mesh=(MeshTri.init_sqsymmetric() if kind=='smooth' else MeshTri.init_lshaped()).refined(level)
    basis=Basis(mesh,ElementTriP1() if degree==1 else ElementTriP2(),intorder=8)
    @LinearForm
    def load(v,w):
        return (2*np.pi**2*exact(w.x,kind) if kind=='smooth' else 0.)*v
    @Functional
    def error(w):
        d=gradient(w.x,kind)-w.u.grad
        return d[0]**2+d[1]**2
    A=asm(laplace,basis);b=asm(load,basis);u=basis.zeros()
    boundary=basis.get_dofs().all();u[boundary]=exact(basis.doflocs[:,boundary],kind)
    u=solve(*condense(A,b,x=u,D=boundary))
    return basis.N,float(np.sqrt(asm(error,basis,u=basis.interpolate(u))))

if __name__=='__main__':
    for kind in ('smooth','singular'):
        for degree in (1,2):
            for level in range(1,5):print(kind,degree,level,experiment(kind,degree,level),flush=True)
