"""Advección-difusión estacionaria: datos para estudiar régimen asintótico."""
import numpy as np
from scipy.sparse import diags
from scipy.sparse.linalg import spsolve

def boundary_layer(n,epsilon=.02,xq=.8):
    h=1/n;x=np.linspace(0,1,n+1)
    A=diags([np.full(n-2,-epsilon/h**2-1/(2*h)),np.full(n-1,2*epsilon/h**2),np.full(n-2,-epsilon/h**2+1/(2*h))],[-1,0,1],format='csr')
    u=np.r_[0.,spsolve(A,np.ones(n-1)),0.]
    exact=x-(np.exp((x-1)/epsilon)-np.exp(-1/epsilon))/(1-np.exp(-1/epsilon))
    return x,u,exact,float(np.interp(xq,x,u)),float(xq-(np.exp((xq-1)/epsilon)-np.exp(-1/epsilon))/(1-np.exp(-1/epsilon)))
