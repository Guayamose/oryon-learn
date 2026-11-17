"""Modos de presión débiles para pares P1-P1 y P2-P1 en una malla fija."""
import numpy as np
from scipy.linalg import eigh
from scipy.sparse.linalg import splu
from skfem import MeshTri,Basis,ElementVector,ElementTriP1,ElementTriP2,asm
from skfem.models.poisson import vector_laplace,mass
from skfem.models.general import divergence

def modes(n=6,degree=1):
    mesh=MeshTri.init_tensor(np.linspace(0,1,n+1),np.linspace(0,1,n+1))
    V=Basis(mesh,ElementVector(ElementTriP1() if degree==1 else ElementTriP2()),intorder=5)
    Q=Basis(mesh,ElementTriP1(),intorder=5)
    free=np.setdiff1d(np.arange(V.N),V.get_dofs().all())
    A=asm(vector_laplace,V)[free][:,free].tocsc();B=-asm(divergence,V,Q)[:,free];M=asm(mass,Q).toarray()
    S=B@(-splu(A).solve((-B.T).toarray()))
    eigen,v=eigh((S+S.T)/2,M)
    return mesh,Q,eigen,v

def display_mode(n=6,degree=1):
    """Presión normalizada de la figura; proyección M-ortogonal de un tablero."""
    mesh,Q,eigen,v=modes(n,degree)
    M=asm(mass,Q).toarray();ones=np.ones(Q.N)
    if degree==1:
        checker=(-1.)**np.round((mesh.p[0]+mesh.p[1])*n)
        checker-=ones*(ones@M@checker)/(ones@M@ones)
        sub=v[:,eigen<1e-10];vector=sub@(sub.T@M@checker)
        vector-=ones*(ones@M@vector)/(ones@M@ones)
    else:vector=v[:,1]
    return mesh,vector/np.max(np.abs(vector))

if __name__=='__main__':
    for degree in (1,2):
        _,_,eigen,_=modes(degree=degree)
        print('grado velocidad',degree,'autovalores cerca de cero',np.count_nonzero(eigen<1e-10),'primeros:',eigen[:12])
