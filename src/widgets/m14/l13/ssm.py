"""Filtrado, RTS y EM de un modelo lineal gaussiano."""
import numpy as np
from scipy.linalg import cho_factor,cho_solve
from scipy.optimize import minimize


def kalman_history(y,m0,P0,A,Q,H,R):
    """m0,P0 son el prior del primer instante; NaN omite medidas."""
    y=np.asarray(y,float)
    if y.ndim==1:y=y[:,None]
    m=np.asarray(m0,float).copy();P=np.asarray(P0,float).copy()
    pm=[];pP=[];fm=[];fP=[];ll=0.
    for t,obs in enumerate(y):
        if t:m=A@m;P=A@P@A.T+Q;P=(P+P.T)/2
        pm.append(m.copy());pP.append(P.copy());mask=np.isfinite(obs)
        if mask.any():
            h=H[mask,:];r=R[np.ix_(mask,mask)];e=obs[mask]-h@m;S=h@P@h.T+r
            factor=cho_factor(S,lower=True);K=cho_solve(factor,h@P).T
            ll-=.5*(len(e)*np.log(2*np.pi)+2*np.log(np.diag(factor[0])).sum()+e@cho_solve(factor,e))
            m=m+K@e;J=np.eye(len(m))-K@h;P=J@P@J.T+K@r@K.T;P=(P+P.T)/2
        fm.append(m.copy());fP.append(P.copy())
    return np.array(pm),np.array(pP),np.array(fm),np.array(fP),float(ll)


def rts(history,A):
    pm,pP,fm,fP,_=history;T=len(fm);sm=fm.copy();sP=fP.copy()
    cross=np.empty((T-1,len(fm[0]),len(fm[0])))
    for t in range(T-2,-1,-1):
        factor=cho_factor(pP[t+1],lower=True)
        J=cho_solve(factor,A@fP[t]).T
        sm[t]=fm[t]+J@(sm[t+1]-pm[t+1])
        sP[t]=fP[t]+J@(sP[t+1]-pP[t+1])@J.T
        sP[t]=(sP[t]+sP[t].T)/2
        cross[t]=J@sP[t+1]  # Cov(x_t, x_{t+1} | y_1:T)
    return sm,sP,cross


def em_local(y,m0,P0,q,r,steps=80):
    y=np.asarray(y,float);mask=np.isfinite(y);history=[]
    for _ in range(steps+1):
        h=kalman_history(y,np.array([m0]),np.array([[P0]]),np.ones((1,1)),
                         np.array([[q]]),np.ones((1,1)),np.array([[r]]))
        history.append((q,r,h[-1]));m,P,C=rts(h,np.ones((1,1)))
        if len(history)==steps+1:break
        q=float(np.mean((m[1:,0]-m[:-1,0])**2+P[1:,0,0]+P[:-1,0,0]-2*C[:,0,0]))
        r=float(np.mean((y[mask]-m[mask,0])**2+P[mask,0,0]))
    return np.array(history)


def local_likelihood_gradient(theta,y,m0,P0):
    """Log-verosimilitud y gradiente en log q, log r."""
    q,r=np.exp(theta);m=float(m0);P=float(P0);dm=np.zeros(2);dP=np.zeros(2)
    ll=0.;grad=np.zeros(2)
    for t,obs in enumerate(y):
        if t:P+=q;dP+=np.array([q,0.])
        if not np.isfinite(obs):continue
        e=obs-m;S=P+r;de=-dm;dS=dP+np.array([0.,r])
        ll-=.5*(np.log(2*np.pi*S)+e*e/S)
        grad-=.5*((1/S-e*e/S**2)*dS+2*e/S*de)
        K=P/S;dK=(dP*S-P*dS)/S**2
        oldP=P;m+=K*e;dm=dm+dK*e+K*de;P=(1-K)*oldP;dP=(1-K)*dP-dK*oldP
    return float(ll),grad


def fit_local(y,m0,P0,q0,r0):
    trace=[]
    def objective(theta):
        ll,g=local_likelihood_gradient(theta,y,m0,P0)
        return -ll,-g
    def callback(theta):
        ll,_=local_likelihood_gradient(theta,y,m0,P0)
        trace.append((np.exp(theta[0]),np.exp(theta[1]),ll))
    initial=np.log([q0,r0]);ll,_=local_likelihood_gradient(initial,y,m0,P0)
    trace.append((q0,r0,ll))
    fit=minimize(objective,initial,jac=True,method='L-BFGS-B',bounds=[(-15,12),(-15,12)],
                 callback=callback,options={'maxiter':200,'ftol':1e-12,'gtol':1e-8})
    return fit,np.array(trace)


def ar_likelihood_gradient(theta,y,m0,P0):
    """Modelo x_t=a*x_(t-1)+ruido; a=tanh(theta[0]), q/r positivas."""
    a=np.tanh(theta[0]);q,r=np.exp(theta[1:]);da=1-a*a
    m=float(m0);P=float(P0);dm=np.zeros(3);dP=np.zeros(3);ll=0.;grad=np.zeros(3)
    for t,obs in enumerate(y):
        if t:
            oldm,oldP=m,P
            m=a*oldm;dm=a*dm+np.array([da*oldm,0.,0.])
            P=a*a*oldP+q
            dP=a*a*dP+np.array([2*a*da*oldP,q,0.])
        if not np.isfinite(obs):continue
        e=obs-m;S=P+r;de=-dm;dS=dP+np.array([0.,0.,r])
        ll-=.5*(np.log(2*np.pi*S)+e*e/S)
        grad-=.5*((1/S-e*e/S**2)*dS+2*e/S*de)
        K=P/S;dK=(dP*S-P*dS)/S**2;oldP=P
        m+=K*e;dm=dm+dK*e+K*de;P=(1-K)*oldP;dP=(1-K)*dP-dK*oldP
    return float(ll),grad


def em_matrix(y,m0,P0,A,Q,H,R,steps=15):
    """Aprende A,Q,R con H y prior conocidos y observaciones completas."""
    y=np.asarray(y,float)
    if not np.isfinite(y).all():raise ValueError('Este paso M exige medidas completas')
    hist=[]
    for iteration in range(steps+1):
        h=kalman_history(y,m0,P0,A,Q,H,R);hist.append(h[-1])
        if iteration==steps:break
        m,P,C=rts(h,A)
        E=P+np.einsum('ti,tj->tij',m,m)
        E10=C.transpose(0,2,1)+np.einsum('ti,tj->tij',m[1:],m[:-1])
        S00=E[:-1].sum(axis=0);S11=E[1:].sum(axis=0);S10=E10.sum(axis=0)
        A=np.linalg.solve(S00,S10.T).T
        Q=(S11-A@S10.T-S10@A.T+A@S00@A.T)/(len(y)-1);Q=(Q+Q.T)/2
        R=np.zeros_like(R)
        for t in range(len(y)):
            hm=H@m[t]
            R+=np.outer(y[t]-hm,y[t]-hm)+H@P[t]@H.T
        R/=len(y);R=(R+R.T)/2
    return A,Q,R,np.array(hist)
