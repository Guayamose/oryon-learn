"""Control sintético y SDID convexos con datos primarios versionados."""
import hashlib,urllib.request
from pathlib import Path
import numpy as np
import cvxpy as cp

REVISION='eaf905d96bdcd26d7b7386a8afa5f31488ffbfd0'
URL=f'https://raw.githubusercontent.com/synth-inference/synthdid/{REVISION}/experiments/california_smoking/data/raw/california_prop99.txt'
SHA256='0dd5e2b7cd44c99fa1f67764bb727dd436a4f65c7aee8541a663d0d4122f4014'
STATES=['Alabama','Arkansas','Colorado','Connecticut','Delaware','Georgia','Idaho','Illinois','Indiana','Iowa','Kansas','Kentucky','Louisiana','Maine','Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada','New Hampshire','New Mexico','North Carolina','North Dakota','Ohio','Oklahoma','Pennsylvania','Rhode Island','South Carolina','South Dakota','Tennessee','Texas','Utah','Vermont','Virginia','West Virginia','Wisconsin','Wyoming','California']

def load_data(path):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True)
    if not path.exists():
        with urllib.request.urlopen(URL,timeout=90) as r:data=r.read()
        if hashlib.sha256(data).hexdigest()!=SHA256:raise ValueError('Hash inesperado')
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest()!=SHA256:raise ValueError('Archivo modificado')
    data=np.loadtxt(path)
    if data.shape!=(39,39) or int(data[0,-1])!=3:raise ValueError('Matriz fuente inesperada')
    return np.arange(1970,2001), data[8:,:].T

def simplex_fit(A,b,ridge=0.,intercept=False):
    A,b=np.asarray(A,float),np.asarray(b,float)
    if A.ndim!=2 or b.shape!=(A.shape[0],) or not np.isfinite(A).all() or not np.isfinite(b).all() or ridge<0:
        raise ValueError('Dimensiones o parámetros inválidos')
    w=cp.Variable(A.shape[1]);offset=cp.Variable() if intercept else 0.
    objective=cp.sum_squares(A@w+offset-b)/A.shape[0]+ridge**2*cp.sum_squares(w)
    problem=cp.Problem(cp.Minimize(objective),[w>=0,cp.sum(w)==1])
    problem.solve(solver='CLARABEL')
    if problem.status not in ('optimal','optimal_inaccurate') or w.value is None:raise RuntimeError('Optimización fallida')
    weights=np.maximum(np.asarray(w.value).reshape(-1),0);weights/=weights.sum()
    return weights,float(offset.value) if intercept else 0.

def synth_weights(Y0_pre,y1_pre):return simplex_fit(Y0_pre,y1_pre)[0]

def fit_sc(Y,target,pre=19,excluded=()):
    Y=np.asarray(Y,float);donors=[i for i in range(len(Y)) if i!=target and i not in excluded]
    if pre<2 or pre>=Y.shape[1] or not donors:raise ValueError('Muestra inválida')
    weights=synth_weights(Y[donors,:pre].T,Y[target,:pre]);synthetic=weights@Y[donors]
    gap=Y[target]-synthetic
    before=float(np.sqrt(np.mean(gap[:pre]**2)));after=float(np.sqrt(np.mean(gap[pre:]**2)))
    return {'target':int(target),'donors':donors,'weights':weights,'synthetic':synthetic,'gap':gap,
            'pre_rmspe':before,'post_rmspe':after,'ratio':after/before if before>0 else np.inf,
            'mean_post_gap':float(gap[pre:].mean())}

def fit_sdid(Y,target,pre=19):
    Y=np.asarray(Y,float);donors=[i for i in range(len(Y)) if i!=target]
    controls=Y[donors];treated=Y[target];npost=Y.shape[1]-pre
    noise=float(np.std(np.diff(controls[:,:pre],axis=1),ddof=1))
    zeta_omega=npost**.25*noise;zeta_lambda=1e-6*noise
    omega,offset=simplex_fit(controls[:,:pre].T,treated[:pre],ridge=zeta_omega,intercept=True)
    lam,offset_t=simplex_fit(controls[:,:pre],controls[:,pre:].mean(axis=1),ridge=zeta_lambda,intercept=True)
    delta=treated-omega@controls
    estimate=float(delta[pre:].mean()-delta[:pre]@lam)
    return {'estimate':estimate,'omega':omega,'lambda':lam,'donors':donors,
            'omega_intercept':offset,'lambda_intercept':offset_t,
            'noise':noise,'zeta_omega':zeta_omega,'zeta_lambda':zeta_lambda}
