"""Volúmenes finitos escalares 1D: MUSCL, Rusanov o Godunov, SSP-RK3.

Las entradas son medias de celda. `speed(u)` debe acotar la velocidad
característica en el intervalo relevante de estados; para un flujo no
convexo, usar una cota global válida, no solo el valor en el estado.
"""
import numpy as np


def minmod(a, b):
    return np.where(a*b > 0, np.sign(a)*np.minimum(np.abs(a), np.abs(b)), 0.0)


def slope_limited(left, u, right, limiter):
    dl, dr = u-left, right-u
    if limiter == 'first':
        return np.zeros_like(u)
    if limiter == 'minmod':
        return minmod(dl, dr)
    if limiter == 'mc':
        return minmod((dl+dr)/2, minmod(2*dl,2*dr))
    if limiter == 'superbee':
        p, q = minmod(2*dl,dr), minmod(dl,2*dr)
        return np.where(np.abs(p)>=np.abs(q),p,q)
    raise ValueError('limitador desconocido')


def godunov_burgers(left, right):
    """Flujo exacto para f(u)=u²/2: choque o rarefacción de entropía."""
    left, right = np.asarray(left), np.asarray(right)
    fl, fr = left*left/2, right*right/2
    rare = np.where(left >= 0, fl, np.where(right <= 0, fr, 0.0))
    shock = np.where((left+right)/2 >= 0, fl, fr)
    return np.where(left <= right, rare, shock)


def godunov_lwr(left, right):
    """Flujo exacto para f(rho)=rho(1-rho), con rho en [0,1]."""
    left, right = np.asarray(left), np.asarray(right)
    fl, fr = left*(1-left), right*(1-right)
    increasing_interval = np.minimum(fl,fr)
    decreasing_interval = np.where((right<=.5)&(left>=.5), .25, np.maximum(fl,fr))
    return np.where(left <= right, increasing_interval, decreasing_interval)


def hll_flux(left, right, flux, s_left, s_right):
    """Flujo HLL para estados vectoriales (..., nvar) y cotas de ondas (...)."""
    left=np.asarray(left,dtype=float); right=np.asarray(right,dtype=float)
    sl=np.asarray(s_left,dtype=float)[...,None]; sr=np.asarray(s_right,dtype=float)[...,None]
    if np.any(sl>sr):
        raise ValueError('las cotas de ondas deben estar ordenadas')
    fl,fr=flux(left),flux(right)
    den=np.where(sr-sl>0,sr-sl,1.0)
    middle=(sr*fl-sl*fr+sl*sr*(right-left))/den
    return np.where(sl>=0,fl,np.where(sr<=0,fr,middle))


def fv_rhs(u, dx, flux, speed, limiter='mc', bc='periodic', numerical_flux=None):
    """Derivada semidiscreta conservativa. Frontera periódica o salida libre."""
    u=np.asarray(u,dtype=float)
    if u.ndim != 1 or len(u)<3 or dx<=0:
        raise ValueError('u debe ser vector de al menos tres celdas y dx positivo')
    if bc not in ('periodic','outflow'):
        raise ValueError('frontera desconocida')
    left=np.roll(u,1); right=np.roll(u,-1)
    if bc == 'outflow':
        left[0]=u[0]; right[-1]=u[-1]
    slope=slope_limited(left,u,right,limiter)
    L=np.empty(len(u)+1); R=np.empty(len(u)+1)
    L[1:-1]=u[:-1]+slope[:-1]/2; R[1:-1]=u[1:]-slope[1:]/2
    if bc == 'periodic':
        L[0]=L[-1]=u[-1]+slope[-1]/2
        R[0]=R[-1]=u[0]-slope[0]/2
    else:
        L[0]=R[0]=u[0]; L[-1]=R[-1]=u[-1]
    if numerical_flux is None:
        alpha=np.maximum(np.asarray(speed(L)),np.asarray(speed(R)))
        faces=(flux(L)+flux(R))/2-alpha*(R-L)/2
    else:
        faces=numerical_flux(L,R)
    return -(faces[1:]-faces[:-1])/dx


def solve_fv(u0, dx, tf, flux, max_speed, cfl=.4, limiter='mc', bc='periodic', numerical_flux=None):
    """SSP-RK3 hasta tf; devuelve (medias finales, metadatos).

    `max_speed` puede devolver un escalar o un vector no negativo. La masa
    cambia por los flujos de frontera en salida libre, y se conserva en
    periódico. El CFL se recalcula en cada paso completo.
    """
    if not np.isfinite(tf) or not np.isfinite(dx) or not 0<cfl<=.5 or tf<0 or dx<=0:
        raise ValueError('se requiere 0 < cfl <= 0.5 y tf >= 0')
    u=np.asarray(u0,dtype=float).copy(); t=0.0; steps=0
    if u.ndim != 1 or len(u)<3 or not np.all(np.isfinite(u)):
        raise ValueError('u debe contener al menos tres valores finitos')
    initial_mass=float(dx*np.sum(u))
    while t < tf:
        speeds=np.asarray(max_speed(u),dtype=float)
        if not np.all(np.isfinite(speeds)) or np.any(speeds<0):
            raise ValueError('velocidad característica inválida')
        a=float(np.max(speeds))
        dt=min(tf-t,cfl*dx/a) if a>0 else tf-t
        L=lambda z: fv_rhs(z,dx,flux,max_speed,limiter,bc,numerical_flux)
        u1=u+dt*L(u)
        u2=.75*u+.25*(u1+dt*L(u1))
        u=u/3+(2/3)*(u2+dt*L(u2))
        t+=dt; steps+=1
    return u, {'time':t,'steps':steps,'initial_mass':initial_mass,'final_mass':float(dx*np.sum(u))}
