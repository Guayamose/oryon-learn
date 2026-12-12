"""2SLS, errores HC0 y conjuntos Anderson-Rubin para un instrumento."""
import numpy as np
from scipy.stats import t as student_t

def _check(y,d,z,X):
    y,d,z=map(lambda a:np.asarray(a,float).reshape(-1),(y,d,z));X=np.asarray(X,float)
    if X.ndim!=2 or any(len(a)!=len(y) for a in (d,z,X)) or len(y)<=X.shape[1]+1:raise ValueError('Dimensiones incompatibles')
    if not all(np.isfinite(a).all() for a in (y,d,z,X)):raise ValueError('Datos no finitos')
    if np.linalg.matrix_rank(np.column_stack((X,z)))<X.shape[1]+1:raise ValueError('Instrumentos colineales')
    return y,d,z,X

def iv2sls(y,d,z,X):
    y,d,z,X=_check(y,d,z,X)
    design=np.column_stack((X,d));instruments=np.column_stack((X,z))
    fitted=instruments@np.linalg.lstsq(instruments,design,rcond=None)[0]
    bread=fitted.T@fitted
    if np.linalg.matrix_rank(bread)<bread.shape[0]:raise ValueError('Instrumento no identifica la muestra')
    beta=np.linalg.solve(bread,fitted.T@y)
    resid=y-design@beta
    influence=np.linalg.solve(bread,(fitted*resid[:,None]).T)
    vcov=influence@influence.T
    return beta,np.sqrt(np.maximum(0,np.diag(vcov)))

def residual(a,X):return a-X@np.linalg.lstsq(X,a,rcond=None)[0]

def ar_test(y,d,z,X,beta,alpha=.05):
    y,d,z,X=_check(y,d,z,X)
    if not 0<alpha<1:raise ValueError('alpha fuera de rango')
    w=residual(y-beta*d,X);zr=residual(z,X);zz=zr@zr
    error=w-zr*(zr@w)/zz;df=len(y)-X.shape[1]-1
    variance=(error@error)/df
    if variance<=0:raise ValueError('Varianza residual nula: test t no definido')
    stat=abs(zr@w)/np.sqrt(zz*variance)
    return bool(stat<=student_t.ppf(1-alpha/2,df)),float(stat)

def anderson_rubin_grid(y,d,z,X,grid,alpha=.05):
    grid=np.asarray(grid,float)
    if grid.ndim!=1 or not np.isfinite(grid).all():raise ValueError('Rejilla no válida')
    return np.array([ar_test(y,d,z,X,b,alpha)[0] for b in grid])

def ar_set(y,d,z,X,alpha=.05):
    """Inversión analítica homocedástica: lista de intervalos, extremos infinitos."""
    y,d,z,X=_check(y,d,z,X)
    if not 0<alpha<1:raise ValueError('alpha fuera de rango')
    zr=residual(z,X);yr=residual(y,X);dr=residual(d,X)
    # A common scale of y and d does not change beta. Scale before products
    # so a change of units does not turn the polynomial into numerical zero.
    scale=max(np.max(np.abs(yr)),np.max(np.abs(dr)))
    if not np.isfinite(scale):raise ValueError('Residuos no finitos')
    if scale>0:yr,dr=yr/scale,dr/scale
    zz=zr@zr;zy=zr@yr;zd=zr@dr;df=len(y)-X.shape[1]-1
    ey=yr-zr*zy/zz;ed=dr-zr*zd/zz
    # A zero residual variance makes the t statistic undefined. Closed
    # interval pairs cannot represent an excluded isolated point.
    if not np.any(ed):
        if not np.any(ey):raise ValueError('Varianza residual nula: conjunto no representable')
    else:
        j=int(np.argmax(np.abs(ed)))
        with np.errstate(over='ignore',invalid='ignore',divide='ignore'):
            zero_beta=ey[j]/ed[j]
            if np.isfinite(zero_beta) and np.array_equal(ey,zero_beta*ed):
                raise ValueError('Varianza residual nula: conjunto no representable')
    c=student_t.ppf(1-alpha/2,df)**2*zz/df
    a=zd*zd-c*(ed@ed);b=-2*zy*zd+2*c*(ey@ed);q=zy*zy-c*(ey@ey)
    coeff_scale=max(abs(a),abs(b),abs(q))
    if not np.isfinite(coeff_scale):raise ValueError('Coeficientes no finitos')
    if coeff_scale==0:return [(-np.inf,np.inf)]
    a,b,q=a/coeff_scale,b/coeff_scale,q/coeff_scale
    if a==0:
        if b==0:return [(-np.inf,np.inf)] if q<=0 else []
        root=-q/b;return [(-np.inf,root)] if b>0 else [(root,np.inf)]
    disc=b*b-4*a*q
    if disc<0:return [(-np.inf,np.inf)] if a<0 else []
    root_term=-0.5*(b+np.copysign(np.sqrt(disc),b))
    if root_term==0:r1=r2=0.0
    else:r1,r2=sorted((root_term/a,q/root_term))
    return [(r1,r2)] if a>0 else [(-np.inf,r1),(r2,np.inf)]
