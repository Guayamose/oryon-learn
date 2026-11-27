"""Contrastes para dos procedimientos; cada función declara su unidad."""
import numpy as np
from scipy.stats import binomtest, t, f

def mcnemar_exact(a,b):
    a=np.asarray(a,dtype=bool); b=np.asarray(b,dtype=bool)
    if a.ndim!=1 or a.shape!=b.shape or len(a)==0: raise ValueError('pares inválidos')
    ab=int(np.sum(a & ~b)); ba=int(np.sum(~a & b)); m=ab+ba
    return {'a_only':ab,'b_only':ba,'p':binomtest(ab,m,.5).pvalue if m else 1.}

def paired_bootstrap(a,b,n_boot=2000,seed=0):
    a=np.asarray(a,float);b=np.asarray(b,float)
    if a.ndim!=1 or a.shape!=b.shape or len(a)<2 or not np.isfinite(a).all() or not np.isfinite(b).all(): raise ValueError('pares inválidos')
    d=a-b; r=np.random.default_rng(seed); index=r.integers(0,len(d),size=(n_boot,len(d)))
    samples=d[index].mean(axis=1); centered=(d-d.mean())[index].mean(axis=1)
    p=(1+np.sum(np.abs(centered)>=abs(d.mean())))/(n_boot+1)
    return float(d.mean()),np.quantile(samples,[.025,.975]),float(p)

def paired_permutation(a,b,n_perm=9999,seed=0):
    a=np.asarray(a,float); b=np.asarray(b,float)
    if a.ndim!=1 or a.shape!=b.shape or len(a)<2 or not np.isfinite(a).all() or not np.isfinite(b).all(): raise ValueError('pares inválidos')
    d=a-b
    rng=np.random.default_rng(seed); signs=rng.choice([-1,1],(n_perm,len(d)))
    p=(1+np.sum(np.abs((signs*d).mean(axis=1))>=abs(d.mean())-1e-15))/(n_perm+1)
    return float(p)

def five_by_two(d):
    d=np.asarray(d,float)
    if d.shape!=(5,2) or not np.isfinite(d).all(): raise ValueError('se requieren cinco pares')
    s2=(d[:,0]-d[:,1])**2/2
    denom=np.sum(s2)
    if denom==0: return np.nan,np.nan
    stat=d[0,0]/np.sqrt(denom/5)
    ft=np.sum(d*d)/(2*denom)
    return float(2*t.sf(abs(stat),5)),float(f.sf(ft,10,5))

def corrected_t(d, n_train, n_test):
    d=np.asarray(d,float)
    if d.ndim!=1 or len(d)<2 or n_train<=0 or n_test<=0: raise ValueError('entrada inválida')
    se=np.sqrt((1/len(d)+n_test/n_train)*np.var(d,ddof=1))
    return float(2*t.sf(abs(d.mean()/se),len(d)-1)) if se else np.nan

def crossed_bootstrap(scores_a,scores_b,n_boot=2000,seed=0):
    a=np.asarray(scores_a,float);b=np.asarray(scores_b,float)
    if a.shape!=b.shape or a.ndim!=2 or min(a.shape)<2: raise ValueError('matrices semilla x ítem incompatibles')
    d=b-a; R,N=d.shape;r=np.random.default_rng(seed);out=np.empty(n_boot)
    for i in range(n_boot):
        seeds=r.integers(R,size=R);items=r.integers(N,size=N)
        out[i]=d[np.ix_(seeds,items)].mean()
    return float(d.mean()),np.quantile(out,[.025,.975])

def almost_dominance(a,b):
    """Índice empírico Wasserstein de violación; cero implica A domina B."""
    a=np.sort(np.asarray(a,float)); b=np.sort(np.asarray(b,float))
    if not len(a) or not len(b) or not np.isfinite(a).all() or not np.isfinite(b).all(): raise ValueError('muestras inválidas')
    grid=np.unique(np.r_[np.linspace(0,1,len(a)+1),np.linspace(0,1,len(b)+1)])
    mid=(grid[:-1]+grid[1:])/2
    qa=a[np.minimum((mid*len(a)).astype(int),len(a)-1)]
    qb=b[np.minimum((mid*len(b)).astype(int),len(b)-1)]
    weight=np.diff(grid)*(qa-qb)**2;total=weight.sum()
    return float(weight[qa<qb].sum()/total) if total>0 else np.nan

def almost_dominance_test(a,b,epsilon=.5,alpha=.05,reps=2000,seed=0):
    """Test aproximado unilateral ASO para muestras independientes, usando bootstrap."""
    from scipy.stats import norm
    a=np.asarray(a,float);b=np.asarray(b,float)
    if a.ndim!=1 or b.ndim!=1 or len(a)<2 or len(b)<2 or not 0<epsilon<1 or not 0<alpha<1 or reps<2:
        raise ValueError('parámetros inválidos')
    estimate=almost_dominance(a,b);rng=np.random.default_rng(seed)
    draws=np.array([almost_dominance(rng.choice(a,len(a),replace=True),rng.choice(b,len(b),replace=True)) for _ in range(reps)])
    if not np.isfinite(estimate) or not np.isfinite(draws).all(): return estimate,np.nan,np.nan
    se=draws.std(ddof=1)
    if se==0: return estimate,np.nan,np.nan
    upper=estimate+norm.ppf(1-alpha)*se
    p=norm.cdf((estimate-epsilon)/se)
    return float(estimate),float(upper),float(p)
