"""RD local lineal y corrección de sesgo mediante matrices NumPy."""
import numpy as np

def _weights(u,h,kernel):
    t=np.abs(u/h)
    if kernel=='triangular':return np.maximum(1-t,0)/h
    if kernel=='uniform':return (t<1).astype(float)/(2*h)
    if kernel=='epanechnikov':return .75*np.maximum(1-t*t,0)/h
    raise ValueError('Kernel desconocido')

def _side(x,y,h,b,kernel,degree=1):
    u=np.asarray(x,float);y=np.asarray(y,float)
    valid=np.abs(u)<max(h,b);u=u[valid];y=y[valid]
    wh=_weights(u,h,kernel);wb=_weights(u,b,kernel)
    P=np.column_stack([u**j for j in range(degree+1)])
    Q=np.column_stack([u**j for j in range(degree+2)])
    if (wh>0).sum()<=degree+1 or (wb>0).sum()<=degree+2:raise ValueError('Muy pocos puntos')
    G=P.T@(wh[:,None]*P);H=Q.T@(wb[:,None]*Q)
    left=np.linalg.solve(G,P.T*wh);right=np.linalg.solve(H,Q.T*wb)
    linear=left@y;quadratic=right@y
    projection=np.linalg.solve(G,P.T@(wh*u**(degree+1)))
    corrected=linear[0]-projection[0]*quadratic[-1]
    influence=left[0]-projection[0]*right[-1]
    res_p=y-P@linear;res_q=y-Q@quadratic
    var_conventional=float(np.sum((left[0]*res_p)**2))
    var_robust=float(np.sum((influence*res_q)**2))
    return float(linear[0]),float(corrected),var_conventional,var_robust

def local_linear_rd(x,y,cutoff=0.,h=20.,b=None,kernel='triangular'):
    x,y=np.asarray(x,float),np.asarray(y,float)
    if x.ndim!=1 or y.shape!=x.shape or not np.isfinite(x).all() or not np.isfinite(y).all() or h<=0:raise ValueError('Datos o ancho inválidos')
    b=h if b is None else float(b)
    if b<=0:raise ValueError('Ancho de sesgo inválido')
    u=x-cutoff;left=_side(u[u<0],y[u<0],h,b,kernel);right=_side(u[u>=0],y[u>=0],h,b,kernel)
    estimate=right[0]-left[0];corrected=right[1]-left[1]
    se=np.sqrt(left[2]+right[2]);se_rb=np.sqrt(left[3]+right[3])
    return {'estimate':float(estimate),'se':float(se),'bias_corrected':float(corrected),'se_robust':float(se_rb),
            'ci_robust':[float(corrected-1.959963984540054*se_rb),float(corrected+1.959963984540054*se_rb)]}

def bandwidth_cv(x,y,candidates,validation_radius=10.):
    """LOO en una región fija; elección predictiva, no selector CCT de MSE del salto."""
    x,y=np.asarray(x,float),np.asarray(y,float);scores=[]
    for h in candidates:
        errors=[]
        for side in (x<0,x>=0):
            u=x[side];v=y[side];w=_weights(u,h,'triangular');P=np.column_stack([np.ones(len(u)),u])
            G=P.T@(w[:,None]*P);inverse=np.linalg.inv(G);beta=inverse@(P.T@(w*v))
            leverage=w*np.einsum('ij,jk,ik->i',P,inverse,P)
            mask=np.abs(u)<=validation_radius
            errors.extend(((v[mask]-P[mask]@beta)/(1-leverage[mask]))**2)
        scores.append(float(np.mean(errors)))
    i=int(np.argmin(scores));return float(candidates[i]),scores

def bandwidth_mse_grid(x,y,candidates,pilot=30.):
    """MSE plug-in aproximado en rejilla: curvatura y varianza HC0 piloto."""
    if pilot<=0 or not candidates or any(h<=0 or h>pilot for h in candidates):
        raise ValueError('Candidatos positivos no mayores que el piloto')
    x,y=np.asarray(x,float),np.asarray(y,float);states=[]
    for side in (x<0,x>=0):
        u=x[side];v=y[side];mask=np.abs(u)<pilot;u=u[mask];v=v[mask]
        q=np.column_stack([np.ones(len(u)),u,u*u]);w=_weights(u,pilot,'triangular')
        beta=np.linalg.solve(q.T@(w[:,None]*q),q.T@(w*v));residual=v-q@beta
        states.append((u,residual,beta[2]))
    scores=[]
    for h in candidates:
        biases=[];variances=[]
        for u,residual,curvature in states:
            p=np.column_stack([np.ones(len(u)),u]);w=_weights(u,h,'triangular')
            influence=np.linalg.solve(p.T@(w[:,None]*p),p.T*w)[0]
            biases.append(float(curvature*(influence@(u*u))))
            variances.append(float(np.sum((influence*residual)**2)))
        scores.append((biases[1]-biases[0])**2+sum(variances))
    return float(candidates[int(np.argmin(scores))]),[float(x) for x in scores]
