"""Soluciones manufacturadas y extrapolación para datos monótonos."""
import numpy as np
import sympy as sp
from scipy.sparse import diags
from scipy.sparse.linalg import spsolve

def manufacture(u_exact,operator):
    """operator recibe la expresión SymPy y devuelve la expresión fuente.

    Devuelve funciones NumPy fuente, valor Dirichlet y derivada normal.
    Las fronteras se evalúan en puntos elegidos por el llamador; para flujo
    difusivo k∂u/∂n se multiplica la derivada normal por k.
    """
    x,y,nx,ny=sp.symbols('x y nx ny');f=sp.simplify(operator(u_exact))
    normal=nx*sp.diff(u_exact,x)+ny*sp.diff(u_exact,y)
    return sp.lambdify((x,y),f,'numpy'),sp.lambdify((x,y),u_exact,'numpy'),sp.lambdify((x,y,nx,ny),normal,'numpy')

def richardson(coarse,medium,fine,r=2,fs=1.25):
    if not np.all(np.isfinite([coarse,medium,fine,r,fs])) or r<=1 or fs<=0:raise ValueError('datos, razón o factor inválidos')
    a=coarse-medium;b=medium-fine
    if a*b<=0 or abs(b)<1e-15 or abs(a)<=abs(b) or abs(fine)<1e-15:
        raise ValueError('datos no monótonos o sin orden positivo; GCI no fiable')
    p=np.log(abs(a/b))/np.log(r)
    ext=fine+(fine-medium)/(r**p-1)
    gci=fs*abs((fine-medium)/fine)/(r**p-1)
    return p,ext,gci

def manufactured_1d(kind,n,bug='none'):
    """-u''=f; Dirichlet izquierdo y Neumann derecho, segundas diferencias."""
    x=np.linspace(0,1,n+1);h=1/n
    if kind=='linear':exact=x;f=np.zeros_like(x);g=1.
    elif kind=='quadratic':exact=x*x;f=np.full_like(x,-2.);g=2.
    elif kind=='sine':exact=np.sin(np.pi*x/2);f=(np.pi/2)**2*exact;g=0.
    elif kind=='mixed':exact=x+x*x+np.sin(np.pi*x/2);f=-2+(np.pi/2)**2*np.sin(np.pi*x/2);g=3.
    else:raise ValueError('solución desconocida')
    if bug not in ('none','neumann','coefficient','source'):raise ValueError('error desconocido')
    from scipy.sparse import lil_matrix
    A=lil_matrix((n,n));rhs=np.zeros(n)
    for i in range(1,n):
        row=i-1;A[row,i-1]=2/h**2
        if i>1:A[row,i-2]=-1/h**2
        A[row,i]=-1/h**2
        rhs[row]=f[i]
    if bug=='coefficient':A[:n-1,:]*=1.1
    if bug=='source':
        xx=x[1:n]+h/2
        rhs[:n-1]=0 if kind=='linear' else -2 if kind=='quadratic' else (np.pi/2)**2*np.sin(np.pi*xx/2) if kind=='sine' else -2+(np.pi/2)**2*np.sin(np.pi*xx/2)
    A[n-1,n-1]=3/(2*h);A[n-1,n-2]=-4/(2*h)
    if n>2:A[n-1,n-3]=1/(2*h)
    rhs[-1]=-g if bug=='neumann' else g
    u=np.r_[0.,spsolve(A.tocsr(),rhs)]
    return x,u,float(np.max(np.abs(u-exact)))
