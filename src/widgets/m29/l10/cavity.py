"""Cavidad 2D Taylor-Hood con tapa suave y continuación estacionaria."""
import numpy as np
from scipy.sparse import bmat
from scipy.sparse.linalg import spsolve
from skfem import MeshTri,Basis,ElementVector,ElementTriP2,ElementTriP1,asm,BilinearForm,LinearForm
from skfem.helpers import dot,grad,mul
from skfem.models.poisson import vector_laplace
from skfem.models.general import divergence

@LinearForm
def convection(v,w):
    return dot(mul(grad(w.u),w.u),v)

@BilinearForm
def convection_jac(du,v,w):
    return dot(mul(grad(du),w.u)+mul(grad(w.u),du),v)

def cavity(n=10,reynolds=(1.,10.,100.)):
    mesh=MeshTri.init_tensor(np.linspace(0,1,n+1),np.linspace(0,1,n+1))
    V=Basis(mesh,ElementVector(ElementTriP2()),intorder=5);Q=Basis(mesh,ElementTriP1(),intorder=5)
    A=asm(vector_laplace,V);B=-asm(divergence,V,Q);nu=V.N;npres=Q.N
    # Identifica componentes vectoriales mediante split_indices, incluidos puntos de arista P2.
    boundary=V.get_dofs().all();horizontal=V.split_indices()[0]
    top=boundary[np.isin(boundary,horizontal)&np.isclose(V.doflocs[1,boundary],1.)]
    x=np.zeros(nu+npres);x[top]=16*V.doflocs[0,top]**2*(1-V.doflocs[0,top])**2
    fixed=np.r_[boundary,nu];free=np.setdiff1d(np.arange(nu+npres),fixed)
    results=[]
    for Re in reynolds:
        visc=1/Re;K=bmat([[visc*A,B.T],[B,None]],format='csr')
        # Primera etapa Stokes y posteriores Newton con línea de búsqueda.
        if not results:
            x[free]=spsolve(K[free][:,free],(-K@x)[free])
            results.append(('Stokes',0,float(np.linalg.norm((K@x)[free])),float(np.linalg.norm((B@x[:nu])[1:])),float(np.linalg.norm(x[:nu]))))
        for it in range(25):
            field=V.interpolate(x[:nu]);conv=asm(convection,V,u=field)
            r=K@x;r[:nu]+=conv;norm=np.linalg.norm(r[free])
            if norm<1e-9:break
            jac=asm(convection_jac,V,u=field);J=K.copy().tolil();J[:nu,:nu]+=jac;J=J.tocsr()
            step=spsolve(J[free][:,free],-r[free]);alpha=1.
            while alpha>1/128:
                trial=x.copy();trial[free]+=alpha*step
                rr=K@trial;rr[:nu]+=asm(convection,V,u=V.interpolate(trial[:nu]))
                if np.linalg.norm(rr[free])<norm:break
                alpha/=2
            if alpha<=1/128:raise RuntimeError('Newton sin descenso')
            x=trial
        else:raise RuntimeError('Newton no converge')
        div=np.linalg.norm((B@x[:nu])[1:])
        results.append((Re,it,float(norm),float(div),float(np.linalg.norm(x[:nu]))))
    return mesh,V,Q,x,results

if __name__=='__main__':
    _,V,Q,_,results=cavity()
    print('Taylor-Hood: grados velocidad, presión',V.N,Q.N)
    for result in results:print('Re, iteraciones Newton, residuo libre, divergencia débil, norma velocidad:',result)
