"""Construcciones elementales QMC y puente browniano."""
import numpy as np
from math import gcd

def van_der_corput(n,base=2):
    if n<0 or base<2:raise ValueError('n o base inválidos')
    out=np.zeros(n)
    for i in range(n):
        k=i;factor=1/base
        while k:out[i]+=(k%base)*factor;k//=base;factor/=base
    return out

def primes(d):
    out=[];x=2
    while len(out)<d:
        if all(x%p for p in out if p*p<=x):out.append(x)
        x+=1
    return out

def halton(n,d):
    return np.column_stack([van_der_corput(n,b) for b in primes(d)])

def star_discrepancy_1d(points):
    x=np.sort(np.asarray(points,dtype=float).ravel());n=len(x)
    if n==0 or np.any((x<0)|(x>=1)):raise ValueError('puntos en [0,1)')
    return float(max(np.max(np.arange(1,n+1)/n-x),np.max(x-np.arange(n)/n)))

def directions_three(bits=30):
    """Primeras tres dimensiones: recurrencias de direcciones binarias."""
    if bits<2 or bits>52:raise ValueError('bits fuera de rango')
    v=np.zeros((3,bits),dtype=np.uint64)
    for j in range(bits):v[0,j]=np.uint64(1) << np.uint64(bits-1-j)
    v[1,0]=np.uint64(1) << np.uint64(bits-1)
    for j in range(1,bits):v[1,j]=v[1,j-1]^(v[1,j-1]>>np.uint64(1))
    v[2,0]=np.uint64(1) << np.uint64(bits-1);v[2,1]=np.uint64(3) << np.uint64(bits-2)
    for j in range(2,bits):v[2,j]=v[2,j-2]^(v[2,j-2]>>np.uint64(2))^v[2,j-1]
    return v

def sobol_points(n,d,direction_numbers):
    """Gray i xor (i>>1); direction_numbers tiene forma (d,bits)."""
    v=np.asarray(direction_numbers,dtype=np.uint64);bits=v.shape[1]
    if n<0 or d<1 or d>v.shape[0] or bits>52 or n>2**bits:raise ValueError('dimensión o longitud inválida')
    out=np.zeros((n,d),dtype=np.uint64)
    for i in range(n):
        gray=i^(i>>1);bit=0
        while gray:
            if gray&1:out[i]^=v[:d,bit]
            gray>>=1;bit+=1
    return out.astype(float)/(2**bits)

def digital_scramble(points,bits,rng):
    """Matriz binaria triangular, desplazamiento digital y ruido bajo el último bit."""
    p=np.asarray(points);n,d=p.shape;integers=np.rint(p*2**bits).astype(np.uint64)
    out=np.zeros_like(integers)
    for dim in range(d):
        masks=rng.integers(0,2,(bits,bits));shift=rng.integers(0,2,bits)
        for i in range(bits):
            value=((integers[:,dim]>>np.uint64(bits-1-i))&1).copy()
            for j in range(i):value^=((integers[:,dim]>>np.uint64(bits-1-j))&1)*np.uint64(masks[i,j])
            value^=np.uint64(shift[i]);out[:,dim]|=value<<np.uint64(bits-1-i)
    return (out.astype(float)+rng.random((n,d)))/2**bits

def nested_owen_scramble(points,bits,rng):
    """Permutaciones binarias independientes por prefijo y dígitos residuales."""
    p=np.asarray(points);n,d=p.shape;integers=np.rint(p*2**bits).astype(np.uint64)
    out=np.zeros_like(integers)
    for dim in range(d):
        permutations={}
        for row in range(n):
            prefix=0;value=0
            for level in range(bits):
                original=int((integers[row,dim]>>np.uint64(bits-1-level))&np.uint64(1))
                key=(level,prefix)
                if key not in permutations:permutations[key]=int(rng.integers(0,2))
                value=(value<<1)|(original^permutations[key])
                prefix=(prefix<<1)|original
            out[row,dim]=value
    return (out.astype(float)+rng.random((n,d)))/2**bits

def lattice(n,z,shift=None):
    z=np.asarray(z,dtype=int)
    if n<2 or any(gcd(int(a),n)!=1 for a in z):raise ValueError('componentes coprimas con n')
    shift=np.zeros(len(z)) if shift is None else np.asarray(shift)
    return (np.arange(n)[:,None]*z[None,:]/n+shift)%1

def centered_discrepancy_sq(points):
    x=np.asarray(points);n,d=x.shape;a=np.abs(x-.5)
    one=np.prod(1+.5*a-.5*a*a,axis=1).mean()
    pair=np.prod(1+.5*a[:,None,:]+.5*a[None,:,:]-.5*np.abs(x[:,None,:]-x[None,:,:]),axis=2).mean()
    return float((13/12)**d-2*one+pair)

def lattice_cbc(n,d):
    """CBC exhaustivo para discrepancia L2 centrada, destinado a mallas pequeñas."""
    if n<2 or d<1:raise ValueError('parámetros inválidos')
    choices=[z for z in range(1,n) if gcd(z,n)==1];z=[1]
    for _ in range(1,d):
        candidate=min(choices,key=lambda a:centered_discrepancy_sq(lattice(n,z+[a])))
        z.append(candidate)
    return np.array(z)

def brownian_paths(z,T=1.,bridge=True):
    """z (réplicas, potencia de dos) -> W(t1),...,W(T)."""
    z=np.asarray(z,dtype=float);batch,n=z.shape
    if n<1 or (n&(n-1)) or T<=0:raise ValueError('n potencia de dos y T positivo')
    if not bridge:return np.cumsum(z*np.sqrt(T/n),axis=1)
    W=np.zeros((batch,n+1));W[:,-1]=np.sqrt(T)*z[:,0];queue=[(0,n)];k=1
    while queue:
        left,right=queue.pop(0)
        if right-left<=1:continue
        mid=(left+right)//2;wl=(right-mid)/(right-left);wr=(mid-left)/(right-left)
        sd=np.sqrt(T/n*(mid-left)*(right-mid)/(right-left))
        W[:,mid]=wl*W[:,left]+wr*W[:,right]+sd*z[:,k];k+=1
        queue.extend([(left,mid),(mid,right)])
    return W[:,1:]
