import heapq, math, time
import numpy as np

def distance(a,b):
    diff=a-b
    return float(diff@diff)

def search_layer(q, entries, ef, graph, vectors, allowed=None):
    """El filtro afecta a los resultados, no a los nodos que se pueden atravesar."""
    visited=set(entries)
    candidates=[]
    best=[]
    for i in entries:
        d=distance(q,vectors[i])
        heapq.heappush(candidates,(d,i))
        if allowed is None or allowed[i]: heapq.heappush(best,(-d,-i))
    while len(best)>ef: heapq.heappop(best)
    while candidates:
        d,i=heapq.heappop(candidates)
        if len(best)>=ef and d > -best[0][0]:
            break
        for j in graph[i]:
            if j in visited: continue
            visited.add(j)
            dj=distance(q,vectors[j])
            if len(best)<ef or (dj,j)<(-best[0][0],-best[0][1]):
                heapq.heappush(candidates,(dj,j))
                if allowed is None or allowed[j]:
                    heapq.heappush(best,(-dj,-j))
                    if len(best)>ef: heapq.heappop(best)
    ranked=sorted((-d,-i) for d,i in best)
    return [i for _,i in ranked], len(visited)

def diversify(q, candidates, vectors, limit):
    chosen=[]
    for i in sorted(set(candidates),key=lambda i:(distance(q,vectors[i]),i)):
        if all(distance(vectors[i],vectors[j]) >= distance(q,vectors[i]) for j in chosen):
            chosen.append(i)
            if len(chosen)==limit: break
    return chosen

class HNSW:
    def __init__(self,M=8,ef_construction=32,seed=20):
        self.M=M; self.ef_construction=ef_construction
        self.rng=np.random.default_rng(seed)
        self.vectors=[]; self.layers=[]; self.entry=None; self.maxlevel=-1
    def add(self,v):
        idx=len(self.vectors); self.vectors.append(v)
        level=int(-math.log(max(float(self.rng.random()),1e-15))/math.log(self.M))
        while len(self.layers)<=level: self.layers.append({})
        for layer in range(level+1): self.layers[layer][idx]=[]
        if self.entry is None:
            self.entry=idx; self.maxlevel=level; return
        ep=self.entry
        for layer in range(self.maxlevel,level,-1):
            ep=search_layer(v,[ep],1,self.layers[layer],self.vectors)[0][0]
        for layer in range(min(level,self.maxlevel),-1,-1):
            ids,_=search_layer(v,[ep],self.ef_construction,self.layers[layer],self.vectors)
            limit=2*self.M if layer==0 else self.M
            selected=diversify(v,ids,self.vectors,limit)
            self.layers[layer][idx]=selected
            for neighbor in selected:
                graph=self.layers[layer]
                graph[neighbor].append(idx)
                if len(graph[neighbor])>limit:
                    graph[neighbor]=diversify(self.vectors[neighbor],graph[neighbor],self.vectors,limit)
            if ids: ep=ids[0]
        if level>self.maxlevel: self.entry=idx; self.maxlevel=level
    def search(self,q,k,ef=40,allowed=None):
        if ef<k: raise ValueError('ef debe ser al menos k')
        ep=self.entry; count=0
        for layer in range(self.maxlevel,0,-1):
            ids,n=search_layer(q,[ep],1,self.layers[layer],self.vectors)
            ep=ids[0];count+=n
        ids,n=search_layer(q,[ep],ef,self.layers[0],self.vectors,allowed)
        return ids[:k],count+n
