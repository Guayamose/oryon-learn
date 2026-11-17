"""Stokes de cavidad con Taylor-Hood y mínimos cuadrados para P1-P1 singular."""
import numpy as np
from scipy.sparse import bmat
from scipy.sparse.linalg import spsolve,lsmr
from skfem import MeshTri,Basis,ElementVector,ElementTriP1,ElementTriP2,asm
from skfem.models.poisson import vector_laplace
from skfem.models.general import divergence

def stokes_cavity(n=6,degree=1):
    mesh=MeshTri.init_tensor(np.linspace(0,1,n+1),np.linspace(0,1,n+1))
    V=Basis(mesh,ElementVector(ElementTriP1() if degree==1 else ElementTriP2()),intorder=5)
    Q=Basis(mesh,ElementTriP1(),intorder=5)
    A=asm(vector_laplace,V);B=-asm(divergence,V,Q);K=bmat([[A,B.T],[B,None]],format='csr')
    boundary=V.get_dofs().all();top=boundary[np.isin(boundary,V.split_indices()[0])&np.isclose(V.doflocs[1,boundary],1)]
    x=np.zeros(V.N+Q.N);x[top]=16*V.doflocs[0,top]**2*(1-V.doflocs[0,top])**2
    fixed=np.r_[boundary,V.N];free=np.setdiff1d(np.arange(len(x)),fixed);rhs=(-K@x)[free];matrix=K[free][:,free]
    if degree==1:
        x[free]=lsmr(matrix,rhs,atol=1e-12,btol=1e-12,maxiter=20000)[0]
    else:x[free]=spsolve(matrix,rhs)
    return mesh,Q,x[V.N:],float(np.linalg.norm((K@x)[free])),float(np.linalg.norm(rhs))

if __name__=='__main__':
    for degree in (1,2):
        mesh,Q,p,res,rhs=stokes_cavity(degree=degree)
        print('P'+str(degree)+'-P1, presión min/max, residuo, norma lado derecho:',p.min(),p.max(),res,rhs)
