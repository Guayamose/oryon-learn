"""Propagación de incertidumbre para difusión 1D."""
import numpy as np
from math import factorial,comb
from scipy.special import roots_hermitenorm

def kl_expansion(kernel,x_grid,n_modes):
    x=np.asarray(x_grid,dtype=float)
    if x.ndim!=1 or len(x)<2 or np.any(np.diff(x)<=0) or not 1<=n_modes<=len(x):raise ValueError('malla o número de modos inválidos')
    w=np.empty_like(x);w[0]=(x[1]-x[0])/2;w[-1]=(x[-1]-x[-2])/2
    w[1:-1]=(x[2:]-x[:-2])/2
    K=np.asarray(kernel(x[:,None],x[None,:]),dtype=float)
    if K.shape!=(len(x),len(x)) or not np.allclose(K,K.T):raise ValueError('núcleo no simétrico')
    sw=np.sqrt(w);vals,vec=np.linalg.eigh(sw[:,None]*K*sw[None,:]);idx=np.argsort(vals)[::-1][:n_modes]
    if np.any(vals[idx]<-1e-10):raise ValueError('núcleo no positivo')
    return np.maximum(vals[idx],0),vec[:,idx]/sw[:,None]

def diffusion(z,level,grid,lam,phi):
    """Campo KL truncado fijo entre mallas; salida u(1/2), diferencias conservativas."""
    z=np.asarray(z,dtype=float);n=2**(level+2);h=1/n;x=(np.arange(n)+.5)*h
    modes=np.stack([np.interp(x,grid,phi[:,j]) for j in range(len(lam))],axis=1)
    k=np.exp(.5*(z@(modes*np.sqrt(lam)[None,:]).T))
    diag=(k[:,:-1]+k[:,1:])/h**2;off=-k[:,1:-1]/h**2;rhs=np.ones_like(diag)
    for j in range(1,n-1):
        a=off[:,j-1]/diag[:,j-1];diag[:,j]-=a*off[:,j-1];rhs[:,j]-=a*rhs[:,j-1]
    u=np.zeros_like(rhs);u[:,-1]=rhs[:,-1]/diag[:,-1]
    for j in range(n-3,-1,-1):u[:,j]=(rhs[:,j]-off[:,j]*u[:,j+1])/diag[:,j]
    return u[:,n//2-1]

def multi_indices(d,p):
    import itertools
    return [a for a in itertools.product(range(p+1),repeat=d) if sum(a)<=p]

def hermite_basis(z,p):
    """Hermite probabilista ortonormal para normales estándar independientes."""
    z=np.asarray(z,dtype=float);d=z.shape[1];one=[np.ones_like(z)]
    if p>=1:one.append(z)
    for n in range(1,p):one.append((z*one[n]-np.sqrt(n)*one[n-1])/np.sqrt(n+1))
    indices=multi_indices(d,p)
    return np.column_stack([np.prod([one[a[j]][:,j] for j in range(d)],axis=0) for a in indices]),indices

def gauss_normal(n):
    x,w=roots_hermitenorm(n)
    return x,w/np.sqrt(2*np.pi)

def smolyak_normal_2d(level):
    """ΔQ_i⊗ΔQ_j, i+j≤level+2; reglas Gaussianas non-anidadas."""
    def delta(i):
        x,w=gauss_normal(i)
        if i==1:return x,w
        a,b=gauss_normal(i-1)
        return np.r_[x,a],np.r_[w,-b]
    nodes=[];weights=[]
    for i in range(1,level+2):
        for j in range(1,level+3-i):
            a,wa=delta(i);b,wb=delta(j)
            for x,wx in zip(a,wa):
                for y,wy in zip(b,wb):
                    nodes.append((round(float(x),14),round(float(y),14)));weights.append(wx*wy)
    unique={}
    for node,w in zip(nodes,weights):unique[node]=unique.get(node,0.)+w
    unique={k:v for k,v in unique.items() if abs(v)>1e-13}
    return np.array(list(unique)),np.array(list(unique.values()))

def setup():
    grid=np.linspace(0,1,65)
    lam,phi=kl_expansion(lambda x,y:np.exp(-np.abs(x-y)/.25),grid,2)
    return grid,lam,phi

def uq_experiment():
    grid,lam,phi=setup();solve=lambda z:diffusion(z,4,grid,lam,phi)
    rng=np.random.default_rng(42);train=rng.normal(size=(100,2));y=solve(train)
    X,idx=hermite_basis(train,3);coef=np.linalg.lstsq(X,y,rcond=None)[0]
    valid=rng.normal(size=(1000,2));truth=solve(valid);pred=hermite_basis(valid,3)[0]@coef
    x,w=gauss_normal(5);z=np.array([(a,b) for a in x for b in x]);ww=np.outer(w,w).ravel()
    projected=hermite_basis(z,3)[0].T@(ww*solve(z))
    nodes,weights=smolyak_normal_2d(4);ys=solve(nodes);threshold=.14
    return {'lam':lam,'modes':len(idx),'condition':np.linalg.cond(X),'coef':coef,'projection':projected,
      'relative_rmse':np.linalg.norm(pred-truth)/np.linalg.norm(truth),
      'mc_mean':truth.mean(),'mc_var':truth.var(ddof=1),'mc_exceed':(truth>threshold).mean(),
      'pce_mean':coef[0],'pce_var':sum(coef[1:]**2),'pce_exceed':(pred>threshold).mean(),
      'sparse_nodes':len(nodes),'sparse_weight_sum':weights.sum(),
      'sparse_mean':weights@ys,'sparse_var':weights@(ys**2)-(weights@ys)**2,
      'sparse_exceed':weights@(ys>threshold)}
