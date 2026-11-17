"""Sum-product y max-product en árboles de factores discretos."""
from functools import lru_cache
import numpy as np
from scipy.special import logsumexp


def tree_bp(factors,evidence=None,mode='sum'):
    """Devuelve marginales o configuración MPE y mensajes normalizados.

    factors son instancias Factor de la lección 4. La evidencia fija índices.
    El grafo bipartito debe ser conexo y acíclico, y no admite factores escalares.
    """
    if mode not in ('sum','max') or not factors:raise ValueError('modo o factores inválidos')
    evidence={} if evidence is None else dict(evidence)
    sizes={};adj={};logtables=[]
    for i,factor in enumerate(factors):
        if not factor.scope:raise ValueError('factor escalar no soportado en el árbol')
        node=('f',i);adj[node]=[]
        with np.errstate(divide='ignore'):logtables.append(np.log(factor.values))
        for v,n in zip(factor.scope,factor.values.shape):
            if v in sizes and sizes[v]!=n:raise ValueError('cardinalidades incompatibles')
            sizes[v]=n;vn=('v',v);adj.setdefault(vn,[]).append(node);adj[node].append(vn)
    if not set(evidence)<=set(sizes):raise ValueError('evidencia desconocida')
    for v,s in evidence.items():
        if not isinstance(s,(int,np.integer)) or not 0<=s<sizes[v]:raise ValueError('evidencia fuera de rango')
    root=next(v for v in adj if v[0]=='v');seen=set();stack=[root]
    while stack:
        n=stack.pop()
        if n in seen:continue
        seen.add(n);stack.extend(adj[n])
    if len(seen)!=len(adj) or sum(map(len,adj.values()))//2!=len(adj)-1:
        raise ValueError('el grafo de factores debe ser un árbol conexo')
    pointers={}
    def normalize(x):
        norm=logsumexp(x) if mode=='sum' else np.max(x)
        if not np.isfinite(norm):raise ValueError('evidencia imposible')
        return x-norm
    def local(v):
        out=np.zeros(sizes[v])
        if v in evidence:out[:]=-np.inf;out[evidence[v]]=0.
        return out
    @lru_cache(None)
    def message(src,dst):
        if src[0]=='v':
            out=local(src[1])
            for neighbor in adj[src]:
                if neighbor!=dst:out=out+message(neighbor,src)
            return normalize(out)
        i=src[1];factor=factors[i];target=dst[1];axis=factor.scope.index(target)
        table=logtables[i].copy()
        for j,v in enumerate(factor.scope):
            if v==target:continue
            shape=[1]*len(factor.scope);shape[j]=sizes[v]
            table=table+message(('v',v),src).reshape(shape)
        axes=tuple(j for j in range(len(factor.scope)) if j!=axis)
        if mode=='sum':out=logsumexp(table,axis=axes) if axes else table
        else:
            reordered=np.moveaxis(table,axis,0).reshape(sizes[target],-1)
            indices=np.argmax(reordered,axis=1)
            out=np.max(reordered,axis=1)
            other=tuple(v for v in factor.scope if v!=target)
            dims=tuple(sizes[v] for v in other)
            pointers[(src,dst)]=(other,[np.unravel_index(k,dims) if dims else () for k in indices])
        return normalize(out)
    def belief(v):
        node=('v',v);out=local(v)
        for neighbor in adj[node]:out=out+message(neighbor,node)
        return normalize(out)
    if mode=='sum':
        result={v:np.exp(belief(v)) for v in sizes}
    else:
        first=root[1];result={first:int(np.argmax(belief(first)))}
        def visit_variable(v,parent):
            node=('v',v)
            for f in adj[node]:
                if f==parent:continue
                message(f,node)
                others,choices=pointers[(f,node)]
                for u,value in zip(others,choices[result[v]]):result[u]=int(value)
                for u in others:visit_variable(u,f)
        visit_variable(first,None)
    return result,message.cache_info().currsize
