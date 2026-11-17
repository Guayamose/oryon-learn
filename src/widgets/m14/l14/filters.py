"""EKF, EKF iterado y UKF para un robot con distancia y rumbo."""
import numpy as np
from scipy.linalg import cho_factor,cho_solve


def wrap(a):
    return (a+np.pi)%(2*np.pi)-np.pi


def sigma_points(m,P,alpha=.4,beta=2.,kappa=0.):
    m=np.asarray(m,float);P=np.asarray(P,float);n=len(m)
    lam=alpha**2*(n+kappa)-n;c=n+lam
    if c<=0:raise ValueError('n+lambda debe ser positivo')
    L=np.linalg.cholesky(c*P)
    points=np.vstack([m,m+L.T,m-L.T])
    wm=np.full(2*n+1,1/(2*c));wc=wm.copy();wm[0]=lam/c
    wc[0]=wm[0]+1-alpha**2+beta
    return points,wm,wc


def unscented_transform(f,m,P,alpha=.4,beta=2.,kappa=0.):
    points,wm,wc=sigma_points(m,P,alpha,beta,kappa)
    values=np.array([np.atleast_1d(f(x)) for x in points])
    mean=wm@values;centered=values-mean
    cov=np.einsum('i,ij,ik->jk',wc,centered,centered)
    return mean,(cov+cov.T)/2


def motion(x,u,dt=1.):
    px,py,theta=x;v,omega=u
    return np.array([px+v*dt*np.cos(theta),py+v*dt*np.sin(theta),wrap(theta+omega*dt)])


def motion_jac(x,u,dt=1.):
    theta=x[2];v=u[0]
    return np.array([[1.,0.,-v*dt*np.sin(theta)],[0.,1.,v*dt*np.cos(theta)],[0.,0.,1.]])


def observe(x,landmark):
    d=np.asarray(landmark)-x[:2];r=np.hypot(*d)
    if r<1e-8:raise ValueError('Rumbo indefinido en la baliza')
    return np.array([r,wrap(np.arctan2(d[1],d[0])-x[2])])


def observe_jac(x,landmark):
    dx,dy=np.asarray(landmark)-x[:2];r=np.hypot(dx,dy)
    if r<1e-8:raise ValueError('Rumbo indefinido en la baliza')
    return np.array([[-dx/r,-dy/r,0.],[dy/r**2,-dx/r**2,-1.]])


def delta_state(x,y):
    d=np.asarray(x)-np.asarray(y);d=d.copy();d[-1]=wrap(d[-1]);return d


def delta_obs(x,y):
    d=np.asarray(x)-np.asarray(y);d=d.copy();d[-1]=wrap(d[-1]);return d


def gain(P,H,R):
    S=H@P@H.T+R
    return cho_solve(cho_factor(S,lower=True),H@P).T


def ekf_step(m,P,u,y,landmark,Q,R,iterations=1):
    F=motion_jac(m,u);mp=motion(m,u);Pp=F@P@F.T+Q;Pp=(Pp+Pp.T)/2
    x=mp.copy()
    for _ in range(iterations):
        H=observe_jac(x,landmark);K=gain(Pp,H,R)
        residual=delta_obs(y,observe(x,landmark))+H@delta_state(x,mp)
        nxt=mp+K@residual;nxt[-1]=wrap(nxt[-1])
        change=np.linalg.norm(delta_state(nxt,x));x=nxt
        if change<1e-9:break
    H=observe_jac(x if iterations>1 else mp,landmark);K=gain(Pp,H,R)
    J=np.eye(len(m))-K@H;Pnew=J@Pp@J.T+K@R@K.T
    return x,(Pnew+Pnew.T)/2


def anchored_mean(points,weights,angle_idx,anchor):
    out=weights@points
    out[angle_idx]=wrap(anchor+weights@wrap(points[:,angle_idx]-anchor))
    return out


def ukf_step(m,P,u,y,landmark,Q,R,alpha=.4,beta=2.,kappa=0.):
    pts,wm,wc=sigma_points(m,P,alpha,beta,kappa)
    prop=np.array([motion(s,u) for s in pts]);mp=anchored_mean(prop,wm,2,motion(m,u)[2])
    dp=np.array([delta_state(s,mp) for s in prop])
    Pp=np.einsum('i,ij,ik->jk',wc,dp,dp)+Q;Pp=(Pp+Pp.T)/2
    pts,wm,wc=sigma_points(mp,Pp,alpha,beta,kappa)
    obs=np.array([observe(s,landmark) for s in pts])
    ym=anchored_mean(obs,wm,1,observe(mp,landmark)[1])
    dx=np.array([delta_state(s,mp) for s in pts]);dy=np.array([delta_obs(s,ym) for s in obs])
    S=np.einsum('i,ij,ik->jk',wc,dy,dy)+R
    C=np.einsum('i,ij,ik->jk',wc,dx,dy)
    K=cho_solve(cho_factor(S,lower=True),C.T).T
    mnew=mp+K@delta_obs(y,ym);mnew[-1]=wrap(mnew[-1])
    Pnew=Pp-K@S@K.T
    return mnew,(Pnew+Pnew.T)/2


def robot_trial(seed,T=30):
    rng=np.random.default_rng(seed)
    P0=np.diag([.25**2,.25**2,.2**2]);Q=np.diag([.02**2,.02**2,.01**2])
    R=np.diag([.15**2,.05**2]);u=np.array([.25,.08])
    landmarks=np.array([[-2.,-2.],[8.,-1.],[2.,8.]])
    truth=rng.multivariate_normal(np.zeros(3),P0);truth[-1]=wrap(truth[-1])
    means=[np.zeros(3) for _ in range(3)];covs=[P0.copy() for _ in range(3)]
    sq=np.zeros(3);nees=np.zeros(3)
    for t in range(T):
        truth=motion(truth,u)+rng.multivariate_normal(np.zeros(3),Q);truth[-1]=wrap(truth[-1])
        beacon=landmarks[t%len(landmarks)]
        y=observe(truth,beacon)+rng.multivariate_normal(np.zeros(2),R);y[-1]=wrap(y[-1])
        means[0],covs[0]=ekf_step(means[0],covs[0],u,y,beacon,Q,R)
        means[1],covs[1]=ekf_step(means[1],covs[1],u,y,beacon,Q,R,iterations=6)
        means[2],covs[2]=ukf_step(means[2],covs[2],u,y,beacon,Q,R)
        for k in range(3):
            error=delta_state(means[k],truth);sq[k]+=error[0]**2+error[1]**2
            nees[k]=error@np.linalg.solve(covs[k],error)
    return sq/T,nees
