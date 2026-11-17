"""Registro y herramientas de selección múltiple para experimentos didácticos."""
from itertools import combinations
from pathlib import Path
import hashlib,json
import numpy as np
from scipy.stats import norm,skew,kurtosis,rankdata
from scipy.cluster.hierarchy import linkage,fcluster
from scipy.spatial.distance import squareform

def register(path,returns,configs,seed):
    x=np.asarray(returns,float);path=Path(path)
    if x.ndim!=2 or x.shape[1]!=len(configs) or not np.isfinite(x).all(): raise ValueError('Registro inválido')
    path.parent.mkdir(parents=True,exist_ok=True)
    np.savez_compressed(path,returns=x)
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    manifest={'seed':seed,'shape':list(x.shape),'sha256':digest,'configurations':configs}
    path.with_suffix('.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf-8')
    return manifest

def run_trials(path,configs,simulate,seed):
    """Ejecuta cada configuración y registra conjuntamente las series alineadas."""
    columns=[np.asarray(simulate(config),float) for config in configs]
    if not columns: raise ValueError('No hay configuraciones')
    returns=np.column_stack(columns)
    return returns,register(path,returns,configs,seed)

def effective_trials(x):
    corr=np.corrcoef(np.asarray(x,float),rowvar=False)
    if not np.isfinite(corr).all(): raise ValueError('Varianza nula')
    m=len(corr)
    return float(m*m/np.sum(corr*corr))

def cluster_count(x,correlation_threshold=.7):
    corr=np.corrcoef(np.asarray(x,float),rowvar=False)
    if not -1<correlation_threshold<1 or not np.isfinite(corr).all(): raise ValueError('Correlación inválida')
    distance=np.sqrt(np.maximum(0,2*(1-corr)));np.fill_diagonal(distance,0)
    if len(corr)==1:return 1
    tree=linkage(squareform(distance,checks=False),method='average')
    groups=fcluster(tree,t=np.sqrt(2*(1-correlation_threshold)),criterion='distance')
    return len(np.unique(groups))

def deflated_sharpe(best,trial_sharpes,n_eff=None):
    x=np.asarray(best,float); s=x.mean()/x.std(ddof=1); trials=np.asarray(trial_sharpes,float)
    n=float(len(trials) if n_eff is None else n_eff)
    if n<1 or len(x)<4: raise ValueError('Entrada insuficiente')
    sd=float(np.std(trials,ddof=1)) if len(trials)>1 else 0.
    g=.5772156649015329
    threshold=0. if n<=1 else sd*((1-g)*norm.ppf(1-1/n)+g*norm.ppf(1-1/(n*np.e)))
    g3=skew(x,bias=False);g4=kurtosis(x,fisher=False,bias=False)
    variance=1-g3*s+(g4-1)*s*s/4
    if variance<=0: raise ValueError('Varianza aproximada no positiva')
    return float(norm.cdf((s-threshold)*np.sqrt(len(x)-1)/np.sqrt(variance))),threshold

def pbo(returns,blocks=6):
    x=np.asarray(returns,float); t,m=x.shape
    if blocks%2 or blocks>t or m<2: raise ValueError('Bloques inválidos')
    parts=np.array_split(np.arange(t),blocks);logits=[]
    for selected in combinations(range(blocks),blocks//2):
        train=np.concatenate([parts[i] for i in selected])
        test=np.concatenate([parts[i] for i in range(blocks) if i not in selected])
        winner=int(np.argmax(x[train].mean(axis=0)))
        rank=rankdata(x[test].mean(axis=0),method='average')[winner]
        omega=rank/(m+1);logits.append(np.log(omega/(1-omega)))
    return float(np.mean(np.array(logits)<0)),np.array(logits)

def stationary_indices(t,b,mean_block,rng):
    if not 1<=mean_block<=t: raise ValueError('Longitud inválida')
    idx=np.empty((b,t),dtype=int);idx[:,0]=rng.integers(t,size=b)
    for i in range(1,t):
        restart=rng.random(b)<1/mean_block
        idx[:,i]=np.where(restart,rng.integers(t,size=b),(idx[:,i-1]+1)%t)
    return idx

def reality_spa(d,b=199,mean_block=10,seed=1):
    x=np.asarray(d,float);t,m=x.shape
    rng=np.random.default_rng(seed);ix=stationary_indices(t,b,mean_block,rng)
    mu=x.mean(axis=0)
    # Una réplica a la vez evita asignar B×T×M.
    boot=np.vstack([x[row].mean(axis=0) for row in ix])
    centered=np.sqrt(t)*(boot-mu);scale=centered.std(axis=0,ddof=1)
    if np.any(scale<=0): raise ValueError('Escala nula')
    z=np.sqrt(t)*mu/scale;rc=np.sqrt(t)*mu
    pr=(1+np.sum(np.max(centered,axis=1)>=np.max(rc)))/(b+1)
    threshold=-np.sqrt(2*np.log(np.log(t)))
    adjusted=np.where(z<threshold,z,0.)
    ps=(1+np.sum(np.maximum(0,np.max(centered/scale+adjusted,axis=1))>=max(0,np.max(z))))/(b+1)
    return float(pr),float(ps)
