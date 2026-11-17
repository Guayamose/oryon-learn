"""Estimadores de Monte Carlo, controles independientes y eventos raros."""
import numpy as np
from scipy.special import ndtr,ndtri

def antithetic(f,n,rng):
    """n pares: devuelve media, error estándar entre pares y coste 2n."""
    if n<2:raise ValueError('se necesitan al menos dos pares')
    u=rng.random(n);z=(f(u)+f(1-u))/2
    return float(z.mean()),float(z.std(ddof=1)/np.sqrt(n)),2*n

def control_estimate(y,c,mu_c,beta):
    """beta fijado antes de obtener (y,c); sin sesgo si mu_c es exacta."""
    z=np.asarray(y)-beta*(np.asarray(c)-mu_c)
    return float(z.mean()),float(z.std(ddof=1)/np.sqrt(len(z)))

def stratified(f,n_per,rng):
    """Estratos de igual tamaño con n_per muestras independientes en cada uno."""
    if len(n_per)<1 or np.any(np.asarray(n_per)<2):raise ValueError('se requieren al menos dos muestras por estrato')
    k=len(n_per);values=[f((i+rng.random(int(n)))/k) for i,n in enumerate(n_per)]
    estimate=np.mean([v.mean() for v in values])
    se=np.sqrt(sum(v.var(ddof=1)/len(v) for v in values))/k
    return float(estimate),float(se)

def latin_hypercube(n,d,rng):
    return np.column_stack([(rng.permutation(n)+rng.random(n))/n for _ in range(d)])

def asian_pair(n,rng,S0=100.,K=100.,r=.03,sigma=.2,T=1.,m=12):
    dt=T/m;Z=rng.standard_normal((n,m))
    logS=np.log(S0)+np.cumsum((r-sigma**2/2)*dt+sigma*np.sqrt(dt)*Z,axis=1)
    paths=np.exp(logS);discount=np.exp(-r*T)
    return discount*np.maximum(paths.mean(axis=1)-K,0),discount*np.maximum(np.exp(logS.mean(axis=1))-K,0)

def asian_geometric_price(S0=100.,K=100.,r=.03,sigma=.2,T=1.,m=12):
    mean=np.log(S0)+(r-sigma**2/2)*T*(m+1)/(2*m)
    var=sigma**2*T*(m+1)*(2*m+1)/(6*m*m);sd=np.sqrt(var)
    d2=(mean-np.log(K))/sd;d1=d2+sd
    return np.exp(-r*T)*(np.exp(mean+var/2)*ndtr(d1)-K*ndtr(d2))

def gaussian_tail(a,n,rng,mu=None,sigma=1.):
    """IS ordinario no autonormalizado; pesos y contribuciones para diagnóstico."""
    if mu is None:mu=a
    x=rng.normal(mu,sigma,n)
    logw=np.log(sigma)-.5*x*x+.5*((x-mu)/sigma)**2
    z=np.exp(logw)*(x>a);w=np.exp(logw)
    return float(z.mean()),float(z.std(ddof=1)/np.sqrt(n)),float(w.sum()**2/np.sum(w*w)),z

def cross_entropy_is(log_target_indicator,family,n_iter,rho):
    """Ajuste de media gaussiana en covarianza identidad para un score creciente.

    log_target_indicator(x) devuelve (score, log_indicador), con cero en el
    evento final y -inf fuera. family contiene mean, n, rng y threshold.
    Los umbrales intermedios usan cuantiles; las élites se ponderan p/q.
    Se devuelve una propuesta; la estimación usa una muestra independiente.
    """
    mean=np.array(family['mean'],dtype=float);n=int(family['n']);rng=family['rng'];threshold=float(family['threshold'])
    if n<10 or not 0<rho<1 or n_iter<1:raise ValueError('parámetros inválidos')
    history=[]
    for _ in range(n_iter):
        x=rng.normal(size=(n,len(mean)))+mean
        score,log_indicator=log_target_indicator(x)
        level=min(threshold,float(np.quantile(score,1-rho)))
        elite=(score>=level)
        if level>=threshold:elite &= np.isfinite(log_indicator)
        logw=-x@mean+.5*(mean@mean)
        lw=logw[elite];w=np.exp(lw-lw.max())
        mean=np.sum(x[elite]*w[:,None],axis=0)/w.sum()
        history.append((level,mean.copy()))
    return mean,history

def tandem_score(x):
    """Máximo tiempo total de un trabajo en dos servidores FIFO."""
    arrival=np.cumsum(x[:,:,0],axis=1);end1=np.zeros(len(x));end2=np.zeros(len(x));largest=np.zeros(len(x))
    for j in range(x.shape[1]):
        end1=np.maximum(arrival[:,j],end1)+x[:,j,1]
        end2=np.maximum(end1,end2)+x[:,j,2]
        largest=np.maximum(largest,end2-arrival[:,j])
    return largest

def tandem_occupancy(x):
    """Mayor número simultáneo en la red al llegar un trabajo."""
    arrival=np.cumsum(x[:,:,0],axis=1);end1=np.zeros(len(x));end2=np.zeros(len(x));departures=[]
    for j in range(x.shape[1]):
        end1=np.maximum(arrival[:,j],end1)+x[:,j,1]
        end2=np.maximum(end1,end2)+x[:,j,2];departures.append(end2.copy())
    departure=np.stack(departures,axis=1)
    return np.max(np.sum((arrival[:,None,:]<=arrival[:,:,None])&(departure[:,None,:]>arrival[:,:,None]),axis=2),axis=1)

def queue_ce(threshold=15.,jobs=10,n=4000,iterations=5,rho=.1,seed=42,score_fn=tandem_score):
    """Ajusta tasas exponenciales por élites ponderadas; muestra final independiente."""
    rng=np.random.default_rng(seed);target=np.array([1.,1.5,1.5]);rates=target.copy();history=[]
    for _ in range(iterations):
        x=rng.exponential(1/rates,size=(n,jobs,3));score=score_fn(x);level=min(threshold,float(np.quantile(score,1-rho)))
        elite=score>=level;logw=np.sum(np.log(target/rates)+(rates-target)*x,axis=(1,2))
        lw=logw[elite];w=np.exp(lw-lw.max());means=np.sum(x[elite]*w[:,None,None],axis=(0,1))/(jobs*w.sum())
        proposed=np.clip(1/means,.2*target,1.8*target);rates=.3*rates+.7*proposed
        history.append((level,rates.copy()))
    return target,rates,history

def queue_estimate(target,rates,threshold,n=20000,jobs=10,seed=123,score_fn=tandem_score):
    rng=np.random.default_rng(seed);x=rng.exponential(1/rates,size=(n,jobs,3))
    hit=score_fn(x)>=threshold
    logw=np.sum(np.log(target/rates)+(rates-target)*x,axis=(1,2))
    z=np.exp(logw)*hit
    return float(z.mean()),float(z.std(ddof=1)/np.sqrt(n)),int(hit.sum())
