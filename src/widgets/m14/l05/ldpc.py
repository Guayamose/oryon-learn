"""Código sistemático disperso y BP en log-razones para canal binario."""
import numpy as np
import math


def parity_matrix(seed=7,m=12,k=24,degree=3):
    """H=[A | I], m controles, k bits de información y grado de A fijo."""
    if not 1<=degree<=m:raise ValueError('grado inválido')
    rng=np.random.default_rng(seed);A=np.zeros((m,k),dtype=int)
    for j in range(k):A[rng.choice(m,size=degree,replace=False),j]=1
    return np.column_stack((A,np.eye(m,dtype=int)))


def encode(info,H):
    m=H.shape[0];k=H.shape[1]-m
    info=np.asarray(info,dtype=int)
    if info.shape!=(k,) or not np.array_equal(H[:,k:],np.eye(m,dtype=int)):
        raise ValueError('H debe ser sistemática y el mensaje de longitud k')
    return np.r_[info,(H[:,:k]@info)%2]


def decode_bp(received,H,p,steps=40):
    """Retorna (bits, iteraciones, síndrome cero). LLR=log P(0)/P(1)."""
    if not 0<p<.5 or steps<1:raise ValueError('p debe estar en (0,0.5)')
    received=np.asarray(received,dtype=int);H=np.asarray(H,dtype=int)
    m,n=H.shape
    if received.shape!=(n,) or np.any((received!=0)&(received!=1)):
        raise ValueError('bits incompatibles')
    if np.all((H@received)%2==0):return received.copy(),0,True
    channel=(1-2*received)*np.log((1-p)/p)
    checks=[np.flatnonzero(H[a]).tolist() for a in range(m)]
    neighbors=[np.flatnonzero(H[:,i]).tolist() for i in range(n)]
    q={(a,i):channel[i] for a in range(m) for i in checks[a]}
    r={(a,i):0. for a in range(m) for i in checks[a]}
    for iteration in range(1,steps+1):
        for a in range(m):
            values=[math.tanh(q[a,j]/2) for j in checks[a]]
            prefix=[1.]
            for value in values:prefix.append(prefix[-1]*value)
            suffix=[1.]*(len(values)+1)
            for j in range(len(values)-1,-1,-1):suffix[j]=suffix[j+1]*values[j]
            for j,i in enumerate(checks[a]):
                product=max(-1+1e-12,min(1-1e-12,prefix[j]*suffix[j+1]))
                r[a,i]=2*math.atanh(product)
        posterior=channel+np.array([sum(r[a,i] for a in neighbors[i]) for i in range(n)])
        bits=(posterior<0).astype(int)
        if np.all((H@bits)%2==0):return bits,iteration,True
        for a in range(m):
            for i in checks[a]:q[a,i]=posterior[i]-r[a,i]
    return bits,steps,False
