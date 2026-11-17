"""Puntuaciones discretas, ascenso de colina y árbol de Chow-Liu."""
from functools import lru_cache
from itertools import combinations
import numpy as np
from scipy.special import gammaln, xlogy


ASIA_NAMES = ('asia','smoke','tub','lung','bronc','either','xray','dysp')
ASIA_PARENTS = ((),(),(0,),(1,),(1,),(2,3),(5,),(4,5))
ASIA_CPT = ((.01,),(.5,),(.01,.05),(.01,.1),(.3,.6),
            (0.,1.,1.,1.),(.05,.98),(.1,.7,.8,.9))


def sample_asia(n, seed=1):
    """Cada columna es binaria; reproduce las tablas de la lección m14-l02."""
    rng=np.random.default_rng(seed)
    x=np.zeros((n,8),dtype=int)
    for j,ps in enumerate(ASIA_PARENTS):
        ix=np.zeros(n,dtype=int)
        for p in ps: ix=2*ix+x[:,p]
        x[:,j]=(rng.random(n)<np.asarray(ASIA_CPT[j])[ix]).astype(int)
    return x


def family_counts(data, node, parents, cardinalities):
    """Filas: configuraciones de padres; columnas: estados del nodo."""
    data=np.asarray(data,dtype=int)
    parents=tuple(sorted(parents)); r=cardinalities[node]
    q=int(np.prod([cardinalities[p] for p in parents],dtype=int))
    ix=np.zeros(len(data),dtype=int)
    for p in parents: ix=ix*cardinalities[p]+data[:,p]
    counts=np.zeros((q,r),dtype=int)
    np.add.at(counts,(ix,data[:,node]),1)
    return counts


def bdeu(counts, ess=1.):
    """Log evidencia de una familia para una secuencia de observaciones."""
    counts=np.asarray(counts,dtype=float)
    if ess<=0: raise ValueError('ESS debe ser positivo')
    q,r=counts.shape
    return float(np.sum(gammaln(ess/q)-gammaln(ess/q+counts.sum(axis=1))
                 +np.sum(gammaln(ess/(q*r)+counts)-gammaln(ess/(q*r)),axis=1)))


def bic(counts):
    """Puntuación a maximizar: log-verosimilitud menos k log(n)/2."""
    counts=np.asarray(counts,dtype=float); n=counts.sum()
    if n<=0: raise ValueError('Se necesita al menos una observación')
    totals=counts.sum(axis=1,keepdims=True)
    probs=np.divide(counts,totals,out=np.ones_like(counts),where=totals>0)
    return float(xlogy(counts,probs).sum()-.5*counts.shape[0]*(counts.shape[1]-1)*np.log(n))


def scorer(data, cardinalities, kind='bic', ess=1.):
    if kind not in ('bic','bdeu'): raise ValueError('Puntuación desconocida')
    @lru_cache(maxsize=None)
    def local(node, parents):
        counts=family_counts(data,node,parents,cardinalities)
        return bic(counts) if kind=='bic' else bdeu(counts,ess)
    return local


def acyclic(parents):
    d=len(parents); state=np.zeros(d,dtype=int)
    def visit(v):
        if state[v]==1:return False
        if state[v]==2:return True
        state[v]=1
        if not all(visit(p) for p in parents[v]):return False
        state[v]=2
        return True
    return all(visit(i) for i in range(d))


def hill_climb(data, cardinalities, kind='bic', ess=1., max_parents=3, tol=1e-10):
    """DAG vacío, movimientos de una arista y mejora estricta; óptimo local."""
    d=data.shape[1]; local=scorer(data,cardinalities,kind,ess)
    parents=[set() for _ in range(d)]
    trace=[sum(local(i,()) for i in range(d))]
    while True:
        best=tol; chosen=None
        for a in range(d):
            for b in range(d):
                if a==b:continue
                if a in parents[b]:
                    operations=('del','reverse')
                elif b not in parents[a] and len(parents[b])<max_parents:
                    operations=('add',)
                else:continue
                for op in operations:
                    new=[s.copy() for s in parents]
                    if op=='add':new[b].add(a)
                    else:
                        new[b].remove(a)
                        if op=='reverse':
                            if len(new[a])>=max_parents:continue
                            new[a].add(b)
                    if not acyclic(new):continue
                    changed=(b,a) if op=='reverse' else (b,)
                    delta=sum(local(i,tuple(sorted(new[i])))-local(i,tuple(sorted(parents[i]))) for i in changed)
                    if delta>best:best,chosen=delta,new
        if chosen is None:break
        parents=chosen
        trace.append(sum(local(i,tuple(sorted(parents[i]))) for i in range(d)))
    return tuple(tuple(sorted(s)) for s in parents),np.array(trace)


def shd(a,b):
    """Adición, eliminación o inversión de una arista cuesta una unidad."""
    d=len(a);total=0
    for i,j in combinations(range(d),2):
        ea=1 if i in a[j] else -1 if j in a[i] else 0
        eb=1 if i in b[j] else -1 if j in b[i] else 0
        total+=ea!=eb
    return int(total)


def mutual_information(data, i, j, cardinalities):
    counts=np.zeros((cardinalities[i],cardinalities[j]),dtype=float)
    np.add.at(counts,(data[:,i],data[:,j]),1)
    p=counts/counts.sum(); pi=p.sum(axis=1); pj=p.sum(axis=0)
    expected=pi[:,None]*pj[None,:]
    valid=p>0
    return float(np.sum(p[valid]*np.log(p[valid]/expected[valid])))


def chow_liu(data, cardinalities):
    """Árbol no dirigido de expansión máximo por información mutua."""
    d=data.shape[1]
    edges=sorted(((mutual_information(data,i,j,cardinalities),i,j)
                  for i,j in combinations(range(d),2)),key=lambda t:(-t[0],t[1],t[2]))
    parent=list(range(d))
    def root(i):
        while parent[i]!=i:
            parent[i]=parent[parent[i]];i=parent[i]
        return i
    tree=[]
    for weight,i,j in edges:
        a,b=root(i),root(j)
        if a!=b:
            parent[a]=b;tree.append((i,j,weight))
            if len(tree)==d-1:break
    return tree
