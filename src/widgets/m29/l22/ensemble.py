"""EnKF, ETKF, LETKF y partículas para observaciones lineales."""
import numpy as np
from scipy.linalg import cho_factor,cho_solve
from scipy.special import logsumexp


def gaspari_cohn(distance,radius):
    """radio de escala: el soporte termina en distancia 2*radius."""
    q=np.abs(np.asarray(distance,float))/radius
    out=np.zeros_like(q);a=q<=1;b=(q>1)&(q<2)
    z=q[a];out[a]=1-5*z*z/3+5*z**3/8+z**4/2-z**5/4
    z=q[b];out[b]=4-5*z+5*z*z/3+5*z**3/8-z**4/2+z**5/12-2/(3*z)
    return np.clip(out,0,1)


def symmetric_inverse_sqrt(S):
    values,vectors=np.linalg.eigh((S+S.T)/2)
    if values.min()<=0:raise ValueError('La matriz debe ser definida positiva')
    return (vectors/np.sqrt(values))@vectors.T


def etkf_analysis(E,y,H,R,inflation=1.):
    """E tiene forma (estado, miembros); inflación multiplica anomalías."""
    n,N=E.shape;mean=E.mean(axis=1);A=(E-mean[:,None])*inflation
    Z=A/np.sqrt(N-1);Y=H@Z;cf=cho_factor(R,lower=True)
    RY=cho_solve(cf,Y);S=np.eye(N)+Y.T@RY
    w=np.linalg.solve(S,Y.T@cho_solve(cf,y-H@mean))
    return (mean+Z@w)[:,None]+np.sqrt(N-1)*Z@symmetric_inverse_sqrt(S)


def enkf_analysis(E,y,H,R,rng,inflation=1.):
    n,N=E.shape;mean=E.mean(axis=1);A=(E-mean[:,None])*inflation
    E=mean[:,None]+A;Y=H@A
    Cxy=A@Y.T/(N-1);Cyy=Y@Y.T/(N-1)+R
    K=cho_solve(cho_factor(Cyy,lower=True),Cxy.T).T
    noise=rng.multivariate_normal(np.zeros(len(y)),R,size=N).T
    return E+K@(y[:,None]+noise-H@E)


def letkf_analysis(E,y,ids,variance,radius,inflation=1.):
    """LETKF local por nodo: observaciones independientes y distancia periódica."""
    n,N=E.shape;mean=E.mean(axis=1);A=(E-mean[:,None])*inflation
    Z=A/np.sqrt(N-1);Y=Z[ids,:];innovation=y-mean[ids]
    result=np.empty_like(E)
    for i in range(n):
        d=np.abs(ids-i);d=np.minimum(d,n-d)
        precision=gaspari_cohn(d,radius)/variance
        S=np.eye(N)+(Y.T*precision)@Y
        w=np.linalg.solve(S,Y.T@(precision*innovation))
        result[i,:]=mean[i]+Z[i]@w+np.sqrt(N-1)*Z[i]@symmetric_inverse_sqrt(S)
    return result


def l96(x,forcing=8.):
    return (np.roll(x,-1,axis=0)-np.roll(x,2,axis=0))*np.roll(x,1,axis=0)-x+forcing


def rk4(x,dt=.05,forcing=8.):
    a=l96(x,forcing);b=l96(x+dt*a/2,forcing)
    c=l96(x+dt*b/2,forcing);d=l96(x+dt*c,forcing)
    return x+dt*(a+2*b+2*c+d)/6


def particle_update(particles,y,ids,variance,rng):
    """Pesos normalizados estables y remuestreo sistemático."""
    logw=-.5*np.sum((particles[ids]-y[:,None])**2,axis=0)/variance
    w=np.exp(logw-logsumexp(logw));N=len(w)
    ess=1/np.sum(w*w);u=(rng.random()+np.arange(N))/N
    indices=np.searchsorted(np.cumsum(w),u,side='right')
    indices=np.minimum(indices,N-1)
    return particles[:,indices],ess,float(w.max())


def l96_observations(seed=22,cycles=8,dt=.05):
    """Exactamente la verdad y secuencia de medidas del laboratorio l21."""
    rng=np.random.default_rng(seed);truth=8+.1*rng.normal(size=40)
    for _ in range(500):truth=rk4(truth,dt)
    xb=truth+rng.normal(0,1,40);ids=np.arange(0,40,4);windows=[]
    for _ in range(cycles):
        states=[];ys=[]
        for _ in range(4):
            truth=rk4(truth,dt);states.append(truth.copy())
            ys.append(truth[ids]+rng.normal(size=len(ids)))
        windows.append((np.array(states),np.array(ys)))
    return xb,ids,windows


class EnsembleExperiment:
    def __init__(self,N=20,radius=4.,inflation=1.04,seed=101,particles=1000):
        self.N=N;self.radius=radius;self.inflation=inflation
        self.rng=np.random.default_rng(seed);self.rng_pf=np.random.default_rng(seed+1)
        self.xb,self.ids,self.windows=l96_observations()
        self.ensemble=self.xb[:,None]+self.rng.normal(0,1,(40,N))
        self.particles=self.xb[:,None]+self.rng_pf.normal(0,1,(40,particles))
        self.rows=[];self.index=0

    def advance(self,method='letkf'):
        states,ys=self.windows[self.index];ids=self.ids;H=np.eye(40)[ids];R=np.eye(len(ids))
        ess=[]
        for k in range(4):
            self.ensemble=rk4(self.ensemble);self.particles=rk4(self.particles)
            if method=='letkf':
                self.ensemble=letkf_analysis(self.ensemble,ys[k],ids,1.,self.radius,self.inflation)
            elif method=='etkf':
                self.ensemble=etkf_analysis(self.ensemble,ys[k],H,R,self.inflation)
            elif method=='enkf':
                self.ensemble=enkf_analysis(self.ensemble,ys[k],H,R,self.rng,self.inflation)
            else:raise ValueError('método desconocido')
            self.particles,e,_=particle_update(self.particles,ys[k],ids,1.,self.rng_pf);ess.append(e)
        truth=states[-1];mean=self.ensemble.mean(axis=1)
        rmse=np.sqrt(np.mean((mean-truth)**2))
        spread=np.sqrt(np.var(self.ensemble,axis=1,ddof=1).mean())
        pf_rmse=np.sqrt(np.mean((self.particles.mean(axis=1)-truth)**2))
        unique=len(np.unique(self.particles.T,axis=0))
        self.index+=1;self.rows.append((rmse,spread,pf_rmse,np.mean(ess),unique))
        return self.rows[-1]
