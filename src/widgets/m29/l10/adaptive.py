"""Poisson P1, indicador residual y refinamiento conforme por aristas."""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

def geometry(p,t):
    q=p[t];J=np.stack((q[:,1]-q[:,0],q[:,2]-q[:,0]),axis=-1)
    area=np.abs(np.linalg.det(J))/2
    if np.any(area<=0):raise ValueError("triángulo degenerado")
    grad=np.einsum('ij,ejk->eik',np.array([[-1.,-1.],[1.,0.],[0.,1.]]),np.linalg.inv(J))
    return q,area,grad

def edge_table(t):
    raw=np.concatenate((t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]))
    edges,inv,counts=np.unique(np.sort(raw,axis=1),axis=0,return_inverse=True,return_counts=True)
    return edges,inv.reshape(3,-1).T,counts

def solve_poisson(p,t,f,g):
    q,area,grad=geometry(p,t);m=len(t);N=len(p)
    local=area[:,None,None]*np.einsum('eik,ejk->eij',grad,grad)
    row=np.broadcast_to(t[:,:,None],(m,3,3)).ravel();col=np.broadcast_to(t[:,None,:],(m,3,3)).ravel()
    A=coo_matrix((local.ravel(),(row,col)),shape=(N,N)).tocsr()
    bary=np.array([[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]])
    xy=np.einsum('qi,eid->eqd',bary,q);fv=np.broadcast_to(f(xy[:,:,0],xy[:,:,1]),xy.shape[:2])
    b=np.zeros(N);np.add.at(b,t.ravel(),(area[:,None]/3*np.einsum('eq,qi->ei',fv,bary)).ravel())
    edges,_,count=edge_table(t);boundary=np.unique(edges[count==1]);free=np.setdiff1d(np.arange(N),boundary)
    u=np.zeros(N);u[boundary]=g(p[boundary,0],p[boundary,1])
    u[free]=spsolve(A[free][:,free],(b-A@u)[free])
    return u

def residual_estimator(p,t,u,f):
    """eta_K²=h_K²∫_K f² + 1/2 Σ interior h_E∫_E [∇u·n]²."""
    q,area,grad=geometry(p,t);gradient=np.einsum('ei,eid->ed',u[t],grad)
    length=np.linalg.norm(q[:,[1,2,0]]-q[:,[0,1,2]],axis=2)
    h=length.max(axis=1);bary=np.array([[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]])
    xy=np.einsum('qi,eid->eqd',bary,q);fv=np.broadcast_to(f(xy[:,:,0],xy[:,:,1]),xy.shape[:2])
    eta2=h*h*area*np.mean(fv*fv,axis=1)
    edges,elem_edges,count=edge_table(t)
    adjacent=[[] for _ in edges]
    for k,row in enumerate(elem_edges):
        for e in row:adjacent[e].append(k)
    for e in np.flatnonzero(count==2):
        ids=np.asarray(adjacent[e])
        a,b=p[edges[e]];delta=b-a;normal=np.array([delta[1],-delta[0]])/np.linalg.norm(delta)
        jump=(gradient[ids[0]]-gradient[ids[1]])@normal
        eta2[ids]+=.5*np.dot(delta,delta)*jump*jump
    return np.sqrt(eta2)

def mark_dorfler(eta,theta):
    if not 0<theta<=1:raise ValueError("theta debe estar en (0,1]")
    weights=np.asarray(eta)**2
    if weights.sum()==0:return np.array([],dtype=int)
    order=np.argsort(-weights,kind='stable');k=np.searchsorted(np.cumsum(weights[order]),theta*weights.sum())+1
    return order[:k]

def refine(p,t,marked):
    """Biseca aristas más largas marcadas, cerrando conformidad con subdivisión roja/verde."""
    edges,te,_=edge_table(t);length=np.linalg.norm(p[edges[:,0]]-p[edges[:,1]],axis=1)
    chosen=set(te[k,np.argmax(length[te[k]])] for k in marked)
    # Una celda con dos aristas partidas pasa a tres: partición roja sin nodos colgantes.
    while True:
        add={int(e) for row in te if sum(int(x in chosen) for x in row)>=2 for e in row}
        if add.issubset(chosen):break
        chosen.update(add)
    pnew=p.tolist();mid={}
    for e in sorted(chosen):mid[e]=len(pnew);pnew.append(((p[edges[e,0]]+p[edges[e,1]])/2).tolist())
    out=[]
    for (a,b,c),(e0,e1,e2) in zip(t,te):
        hit=[e in chosen for e in (e0,e1,e2)]
        if sum(hit)==0:out.append([a,b,c])
        elif sum(hit)==1:
            if hit[0]:m=mid[e0];out.extend([[a,m,c],[m,b,c]])
            elif hit[1]:m=mid[e1];out.extend([[b,m,a],[m,c,a]])
            else:m=mid[e2];out.extend([[c,m,b],[m,a,b]])
        else:
            x,y,z=mid[e0],mid[e1],mid[e2]
            out.extend([[a,x,z],[x,b,y],[z,y,c],[x,y,z]])
    return np.asarray(pnew),np.asarray(out,dtype=int)

def l_mesh():
    p=np.array([[-1,-1],[0,-1],[1,-1],[-1,0],[0,0],[1,0],[-1,1],[0,1],[1,1]],dtype=float)
    t=np.array([[0,1,4],[0,4,3],[3,4,7],[3,7,6],[4,5,8],[4,8,7]])
    used=np.unique(t);mapping=np.full(len(p),-1);mapping[used]=np.arange(len(used))
    return p[used],mapping[t]

def exact_l(x,y):
    r=np.hypot(x,y);theta=np.mod(np.arctan2(y,x),2*np.pi)
    return r**(2/3)*np.sin(2*theta/3)

def energy_error(p,t,u):
    q,area,grad=geometry(p,t);discrete=np.einsum('ei,eid->ed',u[t],grad)
    bary=np.array([[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]])
    xy=np.einsum('qi,eid->eqd',bary,q);r=np.hypot(xy[:,:,0],xy[:,:,1]);theta=np.mod(np.arctan2(xy[:,:,1],xy[:,:,0]),2*np.pi)
    a=2/3;dr=a*r**(a-1)*np.sin(a*theta);dt=a*r**(a-1)*np.cos(a*theta)
    exact=np.stack((dr*np.cos(theta)-dt*np.sin(theta),dr*np.sin(theta)+dt*np.cos(theta)),axis=-1)
    return np.sqrt(np.sum(area*np.mean(np.sum((exact-discrete[:,None,:])**2,axis=-1),axis=1)))
