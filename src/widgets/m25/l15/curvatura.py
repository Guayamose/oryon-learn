"""Curvatura de Forman equilibrada de Topping et al. para grafos simples."""
import numpy as np

def balanced_forman_curvature(edge_index):
    edges=np.asarray(edge_index,dtype=int)
    if edges.ndim!=2 or edges.shape[0]!=2:
        raise ValueError('edge_index debe tener forma (2, m)')
    if edges.size and (edges.min()<0 or np.any(edges[0]==edges[1])):
        raise ValueError('Se requieren índices no negativos y grafo simple sin bucles')
    n=int(edges.max())+1 if edges.size else 0
    adj=[set() for _ in range(n)]
    for i,j in edges.T:
        adj[int(i)].add(int(j)); adj[int(j)].add(int(i))
    result={}
    for i in range(n):
        for j in sorted(v for v in adj[i] if v>i):
            di,dj=len(adj[i]),len(adj[j])
            if min(di,dj)==1:
                result[i,j]=0.; continue
            common=adj[i]&adj[j]
            left=adj[i]-adj[j]-{j}; right=adj[j]-adj[i]-{i}
            links={(u,v) for u in left for v in right if v in adj[u]}
            L={u for u,v in links}; R={v for u,v in links}
            gamma=max([sum(u==a for a,b in links) for u in L]+[sum(v==b for a,b in links) for v in R]+[0])
            square=(len(L)+len(R))/(gamma*max(di,dj)) if gamma else 0.
            t=len(common)
            result[i,j]=2/di+2/dj-2+2*t/max(di,dj)+t/min(di,dj)+square
    return result
