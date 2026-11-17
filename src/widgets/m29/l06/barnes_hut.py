"""Quadtree Barnes-Hut 2D para puntos distintos en [0,1)²; gravedad suavizada."""
import numpy as np
from numba import njit,prange

@njit
def build_tree(pos,masses):
    n=len(pos);capacity=max(8*n+1,16)
    children=np.full((capacity,4),-1,np.int32);body=np.full(capacity,-1,np.int32)
    center=np.zeros((capacity,2));size=np.zeros(capacity);mass=np.zeros(capacity);com=np.zeros((capacity,2))
    center[0]=[.5,.5];size[0]=1.;used=1
    for i in range(n):
        node=0;depth=0
        while True:
            old=body[node]
            if old==-1:
                body[node]=i;break
            if old>=0:
                if pos[old,0]==pos[i,0] and pos[old,1]==pos[i,1]: raise ValueError('coordenadas coincidentes')
                body[node]=-2
                quadrant=(1 if pos[old,0]>=center[node,0] else 0)+(2 if pos[old,1]>=center[node,1] else 0)
                if used>=capacity: raise RuntimeError('capacidad del árbol insuficiente')
                child=used;used+=1;children[node,quadrant]=child;size[child]=size[node]/2
                center[child,0]=center[node,0]+size[node]*(.25 if quadrant&1 else -.25)
                center[child,1]=center[node,1]+size[node]*(.25 if quadrant&2 else -.25)
                body[child]=old
            quadrant=(1 if pos[i,0]>=center[node,0] else 0)+(2 if pos[i,1]>=center[node,1] else 0)
            child=children[node,quadrant]
            if child<0:
                if used>=capacity: raise RuntimeError('capacidad del árbol insuficiente')
                child=used;used+=1;children[node,quadrant]=child;size[child]=size[node]/2
                center[child,0]=center[node,0]+size[node]*(.25 if quadrant&1 else -.25)
                center[child,1]=center[node,1]+size[node]*(.25 if quadrant&2 else -.25)
                body[child]=i;break
            node=child;depth+=1
            if depth>64: raise RuntimeError('árbol demasiado profundo')
    for node in range(used-1,-1,-1):
        if body[node]>=0:
            i=body[node];mass[node]=masses[i];com[node]=pos[i]
        elif body[node]==-2:
            for j in range(4):
                child=children[node,j]
                if child>=0:
                    mass[node]+=mass[child];com[node,0]+=mass[child]*com[child,0];com[node,1]+=mass[child]*com[child,1]
            if mass[node]>0:com[node]/=mass[node]
    return children[:used],body[:used],center[:used],size[:used],mass[:used],com[:used]

@njit(parallel=True)
def tree_force(pos,children,body,center,size,mass,com,theta,eps):
    n=len(pos);force=np.zeros((n,2));interactions=np.zeros(n,np.int64)
    for i in prange(n):
        stack=np.empty(512,np.int32);stack[0]=0;top=1;overflow=False
        while top:
            top-=1;node=stack[top]
            if mass[node]==0:continue
            if body[node]==i:continue
            dx=com[node,0]-pos[i,0];dy=com[node,1]-pos[i,1];r2=dx*dx+dy*dy
            contains=abs(pos[i,0]-center[node,0])<=size[node]/2 and abs(pos[i,1]-center[node,1])<=size[node]/2
            if body[node]>=0 or (not contains and r2>0 and size[node]/np.sqrt(r2)<theta):
                fac=mass[node]/(r2+eps*eps)**1.5
                force[i,0]+=fac*dx;force[i,1]+=fac*dy;interactions[i]+=1
            else:
                for q in range(4):
                    child=children[node,q]
                    if child>=0:
                        if top>=len(stack):overflow=True;break
                        stack[top]=child;top+=1
                if overflow:break
        if overflow:interactions[i]=-1
    return force,interactions

def barnes_hut(pos,masses,theta=.5,eps=.01):
    pos=np.asarray(pos,dtype=float);masses=np.asarray(masses,dtype=float)
    if pos.ndim!=2 or pos.shape[1]!=2 or masses.shape!=(len(pos),) or len(pos)==0 or not np.all(np.isfinite(pos)) or not np.all(np.isfinite(masses)) or np.any(pos<0) or np.any(pos>=1) or np.any(masses<=0) or theta<0 or eps<=0:raise ValueError('entradas inválidas')
    tree=build_tree(pos,masses)
    force,count=tree_force(pos,*tree,theta,eps)
    if np.any(count<0):raise RuntimeError('pila del árbol insuficiente')
    return force,count,len(tree[0])
