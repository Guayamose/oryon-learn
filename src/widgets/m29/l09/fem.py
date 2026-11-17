"""Ensamblaje P1 triangular para difusión-reacción y condiciones de borde.

Índices desde cero; nodos (n,2), triángulos (m,3). k y c son constantes
por elemento o escalares. f(x,y), g(x,y), alpha(x,y), r(x,y) son funciones
vectorizadas o escalares. Se admiten triángulos en ambas orientaciones.
"""
import numpy as np
from scipy.sparse import coo_matrix, csr_matrix


def _field(value, x, y):
    result=value(x,y) if callable(value) else value
    return np.broadcast_to(np.asarray(result,dtype=float),np.shape(x))


def element_geometry(nodes, triangles):
    nodes=np.asarray(nodes,dtype=float); tri=np.asarray(triangles,dtype=int)
    if nodes.ndim!=2 or nodes.shape[1]!=2 or tri.ndim!=2 or tri.shape[1]!=3 or len(tri)==0 or not np.all(np.isfinite(nodes)):
        raise ValueError('nodos (n,2), triángulos (m,3)')
    if np.any(tri<0) or np.any(tri>=len(nodes)):
        raise ValueError('índice de nodo fuera de rango')
    p=nodes[tri]
    J=np.stack((p[:,1]-p[:,0],p[:,2]-p[:,0]),axis=-1)
    det=np.linalg.det(J)
    scale=np.max(np.abs(J),axis=(1,2))
    if np.any(np.abs(det)<=np.finfo(float).eps*scale*scale):
        raise ValueError('triángulo degenerado')
    ref=np.array([[-1.,-1.],[1.,0.],[0.,1.]])
    gradients=np.einsum('ij,ejk->eik',ref,np.linalg.inv(J))
    return p,np.abs(det)/2,gradients


def assemble_p1(nodes, triangles, k_elem=1.0, c_elem=0.0, f=0.0):
    """Devuelve (K,C,b): rigidez, masa ponderada y carga volumétrica.

    K_ij = integral k grad(phi_i).grad(phi_j), C_ij = integral c phi_i phi_j.
    k,c son constantes por elemento; la carga usa cuadratura triangular de
    grado 2. No incorpora automáticamente condiciones de contorno.
    """
    nodes=np.asarray(nodes,dtype=float); tri=np.asarray(triangles,dtype=int)
    p,area,grad=element_geometry(nodes,tri); m=len(tri); n=len(nodes)
    k=np.broadcast_to(np.asarray(k_elem,dtype=float),(m,))
    c=np.broadcast_to(np.asarray(c_elem,dtype=float),(m,))
    if np.any(k<=0) or np.any(c<0) or not np.all(np.isfinite(k)) or not np.all(np.isfinite(c)):
        raise ValueError('se requiere k positivo y c no negativo y finitos')
    klocal=area[:,None,None]*k[:,None,None]*np.einsum('eik,ejk->eij',grad,grad)
    mass=np.ones((3,3))+np.eye(3)
    clocal=(area*c)[:,None,None]*mass[None,:,:]/12
    rows=np.broadcast_to(tri[:,:,None],(m,3,3)).ravel()
    cols=np.broadcast_to(tri[:,None,:],(m,3,3)).ravel()
    K=coo_matrix((klocal.ravel(),(rows,cols)),shape=(n,n)).tocsr()
    C=coo_matrix((clocal.ravel(),(rows,cols)),shape=(n,n)).tocsr()
    bary=np.array([[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]])
    points=np.einsum('qi,eid->eqd',bary,p)
    values=_field(f,points[:,:,0],points[:,:,1])
    local=(area[:,None]/3)*np.einsum('eq,qi->ei',values,bary)
    b=np.zeros(n); np.add.at(b,tri.ravel(),local.ravel())
    return K,C,b


def assemble_boundary(nodes, edges, g=0.0, alpha=0.0, r=0.0):
    """Retorna (R,b): Neumann g y Robin k du/dn+alpha*u=r.

    Los bordes deben ser disjuntos si no se desea sumar ambas contribuciones.
    Cuadratura Gauss de dos puntos por arista.
    """
    nodes=np.asarray(nodes,dtype=float); edges=np.asarray(edges,dtype=int)
    if edges.ndim!=2 or edges.shape[1]!=2 or np.any(edges<0) or np.any(edges>=len(nodes)):
        raise ValueError('aristas (m,2) con índices válidos')
    p=nodes[edges]; length=np.linalg.norm(p[:,1]-p[:,0],axis=1)
    if np.any(length<=0): raise ValueError('arista degenerada')
    z=np.array([(1-1/np.sqrt(3))/2,(1+1/np.sqrt(3))/2])
    basis=np.stack((1-z,z),axis=1)
    points=np.einsum('qi,eid->eqd',basis,p); x,y=points[:,:,0],points[:,:,1]
    ga=_field(g,x,y); ra=_field(r,x,y); aa=_field(alpha,x,y)
    local_b=(length[:,None]/2)*np.einsum('eq,qi->ei',ga+ra,basis)
    local_R=(length[:,None,None]/2)*np.einsum('eq,qi,qj->eij',aa,basis,basis)
    m=len(edges); rows=np.broadcast_to(edges[:,:,None],(m,2,2)).ravel()
    cols=np.broadcast_to(edges[:,None,:],(m,2,2)).ravel()
    R=coo_matrix((local_R.ravel(),(rows,cols)),shape=(len(nodes),len(nodes))).tocsr()
    b=np.zeros(len(nodes));np.add.at(b,edges.ravel(),local_b.ravel())
    return R,b


def apply_dirichlet(A, b, ids, values):
    """Devuelve (A_ff,b_f,free,lift); b_f incluye -A_fD u_D."""
    A=csr_matrix(A); b=np.asarray(b,dtype=float); ids=np.asarray(ids,dtype=int)
    if A.shape[0]!=A.shape[1] or b.shape!=(A.shape[0],): raise ValueError('formas incompatibles')
    if ids.ndim!=1 or np.any(ids<0) or np.any(ids>=len(b)) or len(np.unique(ids))!=len(ids):
        raise ValueError('índices Dirichlet inválidos o repetidos')
    values=np.broadcast_to(np.asarray(values,dtype=float),ids.shape)
    lift=np.zeros(len(b));lift[ids]=values
    mask=np.ones(len(b),dtype=bool);mask[ids]=False;free=np.flatnonzero(mask)
    return A[free][:,free],(b-A@lift)[free],free,lift


def reconstruct(u_free, free, lift):
    """Inserta la solución reducida en el levantamiento y devuelve todos los nodos."""
    out=np.asarray(lift,dtype=float).copy();out[np.asarray(free,dtype=int)]=u_free
    return out
