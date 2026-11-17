"""GP ReLU de anchura infinita frente a características aleatorias finitas."""
import numpy as np
rng=np.random.default_rng(26)
x=np.linspace(-2,2,12); y=np.sin(x)+rng.normal(0,.12,len(x)); xt=np.linspace(-2.5,2.5,60)
def kernel(a,b):
    a=np.asarray(a);b=np.asarray(b);q=a*a+1; qp=b*b+1
    def relu(cov,q,qp):
        cos=np.clip(cov/np.sqrt(np.outer(q,qp)),-1,1); theta=np.arccos(cos)
        return np.sqrt(np.outer(q,qp))*(np.sin(theta)+(np.pi-theta)*cos)/(2*np.pi)
    first=relu(np.outer(a,b)+1,q,qp)
    return relu(first+1,q/2+1,qp/2+1)
def gp(K,Ks,Kss):
    L=np.linalg.cholesky(K+.12**2*np.eye(len(x))); v=np.linalg.solve(L,Ks)
    return Ks.T@np.linalg.solve(L.T,np.linalg.solve(L,y)),np.diag(Kss)-np.sum(v*v,axis=0)
ref,rv=gp(kernel(x,x),kernel(x,xt),kernel(xt,xt))
for width in (100,500):
    w=rng.normal(size=width);b=rng.normal(size=width)
    A0=np.maximum(0,x[:,None]*w+b);B0=np.maximum(0,xt[:,None]*w+b)
    W=rng.normal(size=(width,width))/np.sqrt(width);bias=rng.normal(size=width)
    A=np.maximum(0,A0@W+bias)/np.sqrt(width);B=np.maximum(0,B0@W+bias)/np.sqrt(width)
    m,v=gp(A@A.T,A@B.T,B@B.T)
    print('anchura',width,'error RMSE media',np.sqrt(np.mean((m-ref)**2)),'error medio varianza',np.mean(abs(v-rv)))
print('NNGP media y varianza primeras',ref[:3],rv[:3])
