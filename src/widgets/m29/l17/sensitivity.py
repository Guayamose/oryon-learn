"""Sensibilidad local y global: Ishigami y SEIR."""
import numpy as np
from scipy.stats import qmc
from numpy.polynomial.legendre import legvander

def ishigami(x,a=7.,b=.1):
    x=np.asarray(x);return np.sin(x[:,0])+a*np.sin(x[:,1])**2+b*x[:,2]**4*np.sin(x[:,0])

def ishigami_exact(a=7.,b=.1):
    v1=(1+b*np.pi**4/5)**2/2;v2=a*a/8;v13=8*b*b*np.pi**8/225;v=v1+v2+v13
    return np.array([v1,v2,0.])/v,np.array([v1+v13,v2,v13])/v

def sobol_indices(f,d,N,sampler):
    """A, B son columnas disjuntas de una muestra (N,2d) uniforme en [0,1]."""
    u=np.asarray(sampler(N,2*d))
    if u.shape!=(N,2*d):raise ValueError('sampler debe devolver (N,2d)')
    A=u[:,:d];B=u[:,d:];ya=f(A);yb=f(B);mix=[]
    for j in range(d):
        ab=A.copy();ab[:,j]=B[:,j];mix.append(f(ab))
    mix=np.stack(mix,axis=1);mean=np.mean(np.r_[ya,yb]);v=np.var(np.r_[ya,yb],ddof=1)
    if v<=0:raise ValueError('varianza nula')
    first=np.mean((yb[:,None]-mean)*(mix-ya[:,None]),axis=0)/v
    total=np.mean((ya[:,None]-mix)**2,axis=0)/(2*v)
    return first,total,(ya,yb,mix)

def bootstrap_sobol(raw,nboot=200,seed=4):
    """Remuestreo de filas emparejadas; para QMC es solo diagnóstico descriptivo."""
    a,b,m=raw;n=len(a);rng=np.random.default_rng(seed);first=[];total=[]
    for _ in range(nboot):
        ix=rng.integers(0,n,n);aa=a[ix];bb=b[ix];mm=m[ix];mean=np.mean(np.r_[aa,bb]);v=np.var(np.r_[aa,bb],ddof=1)
        first.append(np.mean((bb[:,None]-mean)*(mm-aa[:,None]),axis=0)/v)
        total.append(np.mean((aa[:,None]-mm)**2,axis=0)/(2*v))
    return np.quantile(first,[.025,.975],axis=0),np.quantile(total,[.025,.975],axis=0)

def morris(f,d,trajectories=100,seed=17,levels=4):
    if levels<4 or levels%2:raise ValueError('niveles pares >=4')
    rng=np.random.default_rng(seed);delta=levels/(2*(levels-1));paths=[];orders=[];directions=[]
    starts=np.arange(levels//2)/(levels-1)
    for _ in range(trajectories):
        signs=rng.choice([-1,1],d);start=rng.choice(starts,d);x=np.where(signs>0,start,1-start)
        path=[x.copy()];order=rng.permutation(d)
        for j in order:
            x=x.copy();x[j]+=signs[j]*delta;path.append(x.copy())
        paths.append(path);orders.append(order);directions.append(signs)
    paths=np.array(paths);values=np.asarray(f(paths.reshape(-1,d))).reshape(trajectories,d+1);e=np.zeros((trajectories,d))
    for k in range(trajectories):
        for step,j in enumerate(orders[k]):e[k,j]=(values[k,step+1]-values[k,step])/(directions[k][j]*delta)
    return np.mean(np.abs(e),axis=0),np.std(e,axis=0,ddof=1),paths,e

LOW=np.array([.2,.12,.08,.0,.0,.002,.002,20.])
HIGH=np.array([.6,.35,.22,.04,.02,.01,.01,60.])
def seir(u,steps=100,with_grad=False):
    """SEIR normalizado: parámetros sobre [0,1]^8; salida R(T), RK4."""
    u=np.asarray(u,dtype=float);p=LOW+(HIGH-LOW)*u
    beta,sigma,gamma,omega,v,e0,i0,T=p.T;n=len(u)
    y=np.column_stack((1-e0-i0,e0,i0,np.zeros(n)))
    sens=np.zeros((n,4,8));sens[:,0,5]=-1;sens[:,1,5]=1;sens[:,0,6]=-1;sens[:,2,6]=1
    def rhs(y,s):
        S,E,I,R=y.T;inc=beta*S*I
        F=np.stack((-inc+omega*R-v*S,inc-sigma*E,sigma*E-gamma*I,gamma*I-omega*R+v*S),axis=1)
        if not with_grad:return T[:,None]*F,None
        J=np.zeros((n,4,4));J[:,0,0]=-beta*I-v;J[:,0,2]=-beta*S;J[:,0,3]=omega
        J[:,1,0]=beta*I;J[:,1,1]=-sigma;J[:,1,2]=beta*S
        J[:,2,1]=sigma;J[:,2,2]=-gamma;J[:,3,0]=v;J[:,3,2]=gamma;J[:,3,3]=-omega
        D=np.zeros((n,4,8));D[:,0,0]=-S*I;D[:,1,0]=S*I;D[:,1,1]=-E;D[:,2,1]=E
        D[:,2,2]=-I;D[:,3,2]=I;D[:,0,3]=R;D[:,3,3]=-R;D[:,0,4]=-S;D[:,3,4]=S
        ds=T[:,None,None]*(np.einsum('nij,njk->nik',J,s)+D);ds[:,:,7]+=F
        return T[:,None]*F,ds
    h=1/steps
    for _ in range(steps):
        k1,g1=rhs(y,sens)
        k2,g2=rhs(y+h*k1/2,sens+h*g1/2 if with_grad else sens)
        k3,g3=rhs(y+h*k2/2,sens+h*g2/2 if with_grad else sens)
        k4,g4=rhs(y+h*k3,sens+h*g3 if with_grad else sens)
        y+=h*(k1+2*k2+2*k3+k4)/6
        if with_grad:sens+=h*(g1+2*g2+2*g3+g4)/6
    if with_grad:return y[:,3],sens[:,3,:]*(HIGH-LOW)[None,:]
    return y[:,3]

def pce_sobol(coeff,indices):
    idx=np.asarray(indices);c=np.asarray(coeff);var=np.sum(c[1:]**2)
    if var<=0:raise ValueError('varianza nula')
    first=np.array([sum(c[(idx[:,j]>0)&(np.count_nonzero(idx,axis=1)==1)]**2)/var for j in range(idx.shape[1])])
    total=np.array([sum(c[idx[:,j]>0]**2)/var for j in range(idx.shape[1])])
    return first,total

def pce_ishigami(degree=6,n=2048,seed=19):
    import itertools
    indices=[a for a in itertools.product(range(degree+1),repeat=3) if sum(a)<=degree]
    def basis(u):
        x=2*u-1;v=[legvander(x[:,j],degree)*np.sqrt(2*np.arange(degree+1)+1) for j in range(3)]
        return np.column_stack([v[0][:,a]*v[1][:,b]*v[2][:,c] for a,b,c in indices])
    rng=np.random.default_rng(seed);train=rng.random((n,3));y=ishigami(np.pi*(2*train-1))
    X=basis(train);coef=np.linalg.lstsq(X,y,rcond=None)[0]
    test=rng.random((1000,3));truth=ishigami(np.pi*(2*test-1));pred=basis(test)@coef
    return pce_sobol(coef,indices),np.sqrt(np.mean((pred-truth)**2)),np.linalg.cond(X)
