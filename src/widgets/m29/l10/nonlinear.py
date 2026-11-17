"""Difusión k(u)=1+u², P1, Newton amortiguado y jacobiana exacta discreta."""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

def nonlinear_residual_jacobian(p,t,u,f):
    q,area,grad=geometry(p,t);m=len(t);N=len(p)
    bary=np.array([[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]])
    xy=np.einsum('qi,eid->eqd',bary,q);v=u[t];uq=v@bary.T
    gu=np.einsum('ei,eid->ed',v,grad);gu_phi=np.einsum('ed,eid->ei',gu,grad)
    kmean=np.mean(1+uq**2,axis=1)
    fv=np.broadcast_to(f(xy[:,:,0],xy[:,:,1]),xy.shape[:2])
    residual=area[:,None]*(kmean[:,None]*gu_phi-np.einsum('eq,qi->ei',fv,bary)/3)
    stiffness=np.einsum('eid,ejd->eij',grad,grad)*kmean[:,None,None]
    derivative=np.einsum('eq,qj->ej',2*uq,bary)/3
    jac=area[:,None,None]*(stiffness+gu_phi[:,:,None]*derivative[:,None,:])
    R=np.zeros(N);np.add.at(R,t.ravel(),residual.ravel())
    rows=np.broadcast_to(t[:,:,None],(m,3,3)).ravel();cols=np.broadcast_to(t[:,None,:],(m,3,3)).ravel()
    return R,coo_matrix((jac.ravel(),(rows,cols)),shape=(N,N)).tocsr()

def newton_diffusion(p,t,f,tol=1e-10,maxiter=25):
    edges,_,counts=edge_table(t);boundary=np.unique(edges[counts==1])
    free=np.setdiff1d(np.arange(len(p)),boundary);u=np.zeros(len(p));history=[]
    for _ in range(maxiter):
        R,J=nonlinear_residual_jacobian(p,t,u,f);norm=np.linalg.norm(R[free]);history.append(norm)
        if norm<tol:return u,history
        step=spsolve(J[free][:,free],-R[free]);alpha=1.
        while alpha>1/128:
            trial=u.copy();trial[free]+=alpha*step
            if np.linalg.norm(nonlinear_residual_jacobian(p,t,trial,f)[0][free])<norm:break
            alpha/=2
        if alpha<=1/128:raise RuntimeError('Newton sin descenso')
        u=trial
    raise RuntimeError('Newton no converge')
