"""Lennard-Jones 2D en unidades reducidas, con celdas periódicas."""
import numpy as np

def minimum_image(dr,L):
    if L<=0: raise ValueError('L debe ser positiva')
    dr=np.asarray(dr,dtype=float)
    return dr-L*np.floor(dr/L+.5)

def cell_list_pairs(x,L,rc):
    x=np.mod(np.asarray(x,dtype=float),L)
    if x.ndim!=2 or x.shape[1]!=2 or not np.all(np.isfinite(x)) or rc<=0 or rc>L/2: raise ValueError('se requiere x (N,2) y 0<rc≤L/2')
    nc=int(np.floor(L/rc));cell=np.floor(x/(L/nc)).astype(int)%nc
    ids=cell[:,0]*nc+cell[:,1];groups={i:np.flatnonzero(ids==i) for i in np.unique(ids)}
    pieces=[]
    for key,first in groups.items():
        a,b=divmod(int(key),nc)
        neighbors={((a+da)%nc)*nc+(b+db)%nc for da in (-1,0,1) for db in (-1,0,1)}
        for neighbor in neighbors:
            if neighbor not in groups or neighbor<key: continue
            second=groups[neighbor]
            if neighbor==key:
                ii,jj=np.triu_indices(len(first),1);i,j=first[ii],first[jj]
            else:
                i=np.repeat(first,len(second));j=np.tile(second,len(first))
            if not len(i): continue
            dr=minimum_image(x[i]-x[j],L);keep=np.sum(dr*dr,axis=1)<rc*rc
            pairs=np.sort(np.column_stack((i[keep],j[keep])),axis=1)
            if len(pairs):pieces.append(pairs)
    return np.unique(np.vstack(pieces),axis=0) if pieces else np.empty((0,2),dtype=int)

def lj_forces(x,L,rc=2.5):
    pairs=cell_list_pairs(x,L,rc);F=np.zeros_like(x,dtype=float)
    if not len(pairs): return F,0.,0.
    i,j=pairs.T;dr=minimum_image(x[i]-x[j],L);r2=np.sum(dr*dr,axis=1)
    if np.any(r2<1e-16): raise ValueError('partículas superpuestas')
    inv2=1/r2;inv6=inv2**3;inv12=inv6**2
    force=(24*(2*inv12-inv6)*inv2)[:,None]*dr
    np.add.at(F,i,force);np.add.at(F,j,-force)
    shift=4*(rc**-12-rc**-6)
    U=np.sum(4*(inv12-inv6)-shift);virial=np.sum(dr*force)
    return F,float(U),float(virial)

def verlet(x,v,L,dt,rc=2.5):
    F,_,_=lj_forces(x,L,rc);vh=v+.5*dt*F
    x=np.mod(x+dt*vh,L);F2,_,_=lj_forces(x,L,rc)
    return x,vh+.5*dt*F2

def baoab(x,v,L,dt,temp,gamma,rng,rc=2.5):
    if temp<0 or gamma<0: raise ValueError('temperatura o fricción negativas')
    F,_,_=lj_forces(x,L,rc);v=v+.5*dt*F
    x=np.mod(x+.5*dt*v,L);c=np.exp(-gamma*dt)
    v=c*v+np.sqrt(temp*(1-c*c))*rng.normal(size=v.shape)
    x=np.mod(x+.5*dt*v,L);F,_,_=lj_forces(x,L,rc)
    return x,v+.5*dt*F

def observables(x,v,L,rc=2.5):
    _,U,virial=lj_forces(x,L,rc);K=.5*np.sum(v*v);n=len(x)
    return {'energy':K+U,'temperature':K/n,'pressure':(2*K+virial)/(2*L*L)}

def radial_distribution(x,L,bins=40):
    x=np.asarray(x,dtype=float);n=len(x)
    if n<2: raise ValueError('se necesitan dos partículas')
    i,j=np.triu_indices(n,1);r=np.linalg.norm(minimum_image(x[i]-x[j],L),axis=1)
    edges=np.linspace(0,L/2,bins+1);counts,_=np.histogram(r,bins=edges)
    area=np.pi*(edges[1:]**2-edges[:-1]**2)
    expected=.5*n*(n-1)*area/L**2
    return (edges[:-1]+edges[1:])/2,counts/expected
