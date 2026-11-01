"""D3PM categórico: matrices, marginales y posterior exactas."""
import numpy as np

K=4; CLASSES=3; LENGTH=4; T=5; MASK=3
BETAS=np.array([.15,.25,.35,.45,1.])

def matrices(kind):
    result=[np.eye(K)]
    for beta in BETAS:
        if kind=='uniforme':base=np.full((K,K),1/K)
        elif kind=='absorbente':
            base=np.zeros((K,K));base[:,MASK]=1
        else:raise ValueError('Proceso desconocido')
        result.append((1-beta)*np.eye(K)+beta*base)
    return np.stack(result)

def cumulative(Q):
    result=[np.eye(K)]
    for t in range(1,T+1):result.append(result[-1]@Q[t])
    return np.stack(result)

def posterior(Q,B,x0,xt,t):
    # q(x_{t-1}=j | x_t=k,x_0=i), también para hipótesis imposibles.
    prior=B[t-1][x0]
    likelihood=Q[t][:,xt].transpose(1,2,0)
    joint=prior*likelihood;normalizer=joint.sum(axis=-1,keepdims=True)
    return np.divide(joint,normalizer,out=np.zeros_like(joint),where=normalizer>0),normalizer[...,0]>0

for kind in ('uniforme','absorbente'):
    Q=matrices(kind);B=cumulative(Q)
    assert np.allclose(Q.sum(axis=2),1) and np.allclose(B.sum(axis=2),1)
    for t in range(1,T+1):
        x0=np.arange(CLASSES).reshape(-1,1)
        for xt in range(K):
            values=np.full_like(x0,xt);post,valid=posterior(Q,B,x0,values,t)
            assert np.allclose(post.sum(-1),valid.astype(float))
            assert np.allclose(post*B[t][x0,values][...,None],B[t-1][x0]*Q[t][:,xt])
    if kind=='absorbente':
        assert np.allclose(B[T][:,MASK],np.ones(K),rtol=0,atol=1e-15)
    else:assert np.allclose(B[T],np.full((K,K),1/K))
    print(f'{kind}: matrices, marginales y Bayes verificadas en {T} pasos.')

def data_sample(rng,n):
    a=rng.integers(0,CLASSES,size=n);b=rng.integers(0,CLASSES,size=n)
    return np.stack((a,b,a,b),axis=1)

def categorical(rng,prob):
    cumulative=prob.cumsum(axis=-1);u=rng.random(prob.shape[:-1])[...,None]
    return np.minimum((u>cumulative).sum(axis=-1),prob.shape[-1]-1)

def corrupt(rng,x0,B,t):return categorical(rng,B[t][x0])

train_data=data_sample(np.random.default_rng(2601),1024)
test_data=data_sample(np.random.default_rng(2602),512)
print('Secuencias [a,b,a,b], a y b uniformes en {0,1,2}; train/test con semillas independientes.')
