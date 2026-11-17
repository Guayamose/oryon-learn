"""FEM P1 propio en cuadrado y CG con/sin precondicionador PyAMG."""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import cg
import pyamg

def fem_matrix(n):
    x=np.linspace(0,1,n+1);X,Y=np.meshgrid(x,x);p=np.column_stack((X.ravel(),Y.ravel()))
    interior=(p[:,0]>0)&(p[:,0]<1)&(p[:,1]>0)&(p[:,1]<1)
    rng=np.random.default_rng(7);p[interior]+=rng.uniform(-.15/n,.15/n,(np.count_nonzero(interior),2))
    a=(np.arange(n)[:,None]*(n+1)+np.arange(n)[None,:]).ravel();b=a+1;c=a+n+1;d=c+1
    t=np.vstack((np.column_stack((a,b,d)),np.column_stack((a,d,c))))
    q=p[t];J=np.stack((q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=-1);area=np.abs(np.linalg.det(J))/2
    grad=np.einsum('ij,ejk->eik',np.array([[-1.,-1.],[1.,0.],[0.,1.]]),np.linalg.inv(J))
    local=area[:,None,None]*np.einsum('eik,ejk->eij',grad,grad)
    rows=np.broadcast_to(t[:,:,None],local.shape).ravel();cols=np.broadcast_to(t[:,None,:],local.shape).ravel()
    A=coo_matrix((local.ravel(),(rows,cols)),shape=(len(p),len(p))).tocsr()
    free=np.flatnonzero((p[:,0]>0)&(p[:,0]<1)&(p[:,1]>0)&(p[:,1]<1))
    return A[free][:,free]

def compare(n=64):
    A=fem_matrix(n);rng=np.random.default_rng(42);b=rng.normal(size=A.shape[0])
    ml=pyamg.smoothed_aggregation_solver(A,symmetry='symmetric')
    for name,M in [('CG',None),('CG+AMG',ml.aspreconditioner(cycle='V'))]:
        count=[0]
        def callback(x):count[0]+=1
        x,info=cg(A,b,M=M,rtol=1e-8,atol=0,callback=callback)
        print(name,'n',A.shape[0],'iteraciones',count[0],'info',info,'residuo relativo',np.linalg.norm(b-A@x)/np.linalg.norm(b))
    print('niveles',len(ml.levels),'complejidad operador',ml.operator_complexity())

if __name__=='__main__':compare()
