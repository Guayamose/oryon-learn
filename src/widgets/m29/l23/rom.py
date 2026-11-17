"""POD-Galerkin, DEIM y DMD para reacción-difusión 1D."""
import time
import numpy as np
from scipy.linalg import solve_triangular


def laplacian(u,dx):
    out=-2*u.copy()
    out[1:]+=u[:-1]
    out[:-1]+=u[1:]
    return out/dx**2


def initial_profile(n):
    x=np.arange(1,n+1)/(n+1)
    return .8*np.exp(-((x-.3)/.1)**2)


def full_sim(mu,n=400,diffusion=.001,dt=.002,steps=1000,stride=20):
    """Euler explícito; fronteras homogéneas y estado inicial común."""
    dx=1/(n+1)
    if diffusion*dt/dx**2>.5:raise ValueError('Paso difusivo fuera del límite explícito')
    u=initial_profile(n);snapshots=[u.copy()]
    for k in range(steps):
        u=u+dt*(diffusion*laplacian(u,dx)+mu*u*(1-u))
        if (k+1)%stride==0:snapshots.append(u.copy())
    return np.column_stack(snapshots)


def pod(X,r,mass=None):
    """Minimiza el error de proyección con producto de masa opcional."""
    if mass is None:
        U,s,_=np.linalg.svd(X,full_matrices=False)
        return U[:,:r],s
    L=np.linalg.cholesky(mass)
    U,s,_=np.linalg.svd(L.T@X,full_matrices=False)
    V=solve_triangular(L.T,U[:,:r],lower=False)
    return V,s


def deim_indices(U):
    """Selección voraz DEIM para columnas linealmente independientes."""
    ids=[int(np.argmax(abs(U[:,0])))]
    for k in range(1,U.shape[1]):
        coeff=np.linalg.solve(U[ids,:k],U[ids,k])
        residual=U[:,k]-U[:,:k]@coeff
        ids.append(int(np.argmax(abs(residual))))
    return np.array(ids)


def offline(training=(1.,2.,3.),n=400,r=8,m=10):
    snapshots=[full_sim(mu,n=n) for mu in training]
    X=np.column_stack(snapshots);V,s=pod(X,r)
    U,sf=pod(X**2,m);ids=deim_indices(U)
    dx=1/(n+1);A=V.T@laplacian(V,dx)
    # Resolver PᵀU evita invertir explícitamente la matriz de interpolación.
    C=np.linalg.solve(U[ids,:].T,(V.T@U).T).T
    return {'V':V,'U':U,'ids':ids,'A':A,'C':C,'sampleV':V[ids,:],
            'singular':s,'singular_nonlinear':sf,'snapshots':snapshots}


def rom_sim(mu,model,dt=.002,steps=1000,stride=20,diffusion=.001,use_deim=True):
    V=model['V'];a=V.T@initial_profile(V.shape[0]);snapshots=[a.copy()]
    A=diffusion*model['A']+mu*np.eye(V.shape[1])
    for k in range(steps):
        if use_deim:
            nonlin=model['C']@(model['sampleV']@a)**2
        else:
            nonlin=V.T@(V@a)**2
        a=a+dt*(A@a-mu*nonlin)
        if (k+1)%stride==0:snapshots.append(a.copy())
    return V@np.column_stack(snapshots)


def exact_dmd(X,rank):
    X1=X[:,:-1];X2=X[:,1:]
    U,s,Vh=np.linalg.svd(X1,full_matrices=False)
    if rank>len(s) or s[rank-1]<1e-12*s[0]:
        raise ValueError('Rango superior al rango numérico')
    U=U[:,:rank];s=s[:rank];V=Vh[:rank].T
    projected=(U.T@X2@V)/s
    values,W=np.linalg.eig(projected)
    modes=((X2@V)/s)@W
    amplitudes=np.linalg.lstsq(modes,X[:,0],rcond=None)[0]
    return values,modes,amplitudes


def dmd_reconstruct(values,modes,amplitudes,steps):
    return (modes@(amplitudes[:,None]*values[:,None]**np.arange(steps)[None,:])).real


def relative_error(a,b):
    return np.linalg.norm(a-b)/np.linalg.norm(a)
