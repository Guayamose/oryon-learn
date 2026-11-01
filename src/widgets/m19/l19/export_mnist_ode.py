"""Exporta una mezcla empírica MNIST y trayectorias ODE verificables.

Uso: python export_mnist_ode.py <directorio MNIST/raw>
Los archivos oficiales IDX se leen sin torchvision; no hay entrenamiento de red.
"""
import json
import os
import struct
import sys
from pathlib import Path
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
os.environ.setdefault('OMP_NUM_THREADS','1')
import numpy as np
from scipy.integrate import solve_ivp

raw=Path(sys.argv[1]); images=(raw/'train-images-idx3-ubyte').read_bytes(); labels=(raw/'train-labels-idx1-ubyte').read_bytes()
magic,count,h,w=struct.unpack('>IIII',images[:16]); lm,ln=struct.unpack('>II',labels[:8]); assert (magic,lm,h,w)==(2051,2049,28,28) and count==ln
data=np.frombuffer(images,dtype=np.uint8,offset=16).reshape(count,784)[:32].astype(float)/127.5-1
targets=np.frombuffer(labels,dtype=np.uint8,offset=8)[:32]
indices=[int(np.flatnonzero(targets==0)[0]),int(np.flatnonzero(targets==1)[0])]
centers=data.copy(); s0=.35
def coefficients(t):
    a=np.exp(-.5*(.1*t+2.45*t*t)); var=a*a*s0*s0+1-a*a
    return a,var,.1+4.9*t
def score(t,x):
    a,var,_=coefficients(t); diff=a*centers-x; logits=-np.sum(diff*diff,axis=1)/(2*var); weights=np.exp(logits-np.max(logits)); weights/=weights.sum()
    return weights@diff/var
def drift(t,x):
    _,_,beta=coefficients(t); return -.5*beta*(x+score(t,x))
def solve(x,t0,t1):
    sol=solve_ivp(drift,(t0,t1),x,method='RK45',rtol=1e-6,atol=1e-7)
    assert sol.success and np.isfinite(sol.y).all()
    return sol.y[:,-1],int(sol.nfev)
z=[]; source=[]; enc_nfe=[]
for i in indices:
    source.append(data[i]); q,n=solve(data[i],0,1);z.append(q);enc_nfe.append(n)
z0,z1=z; norm0=np.linalg.norm(z0);norm1=np.linalg.norm(z1); angle=np.arccos(np.clip(z0@z1/(norm0*norm1),-1,1))
def slerp(u):
    direction=(np.sin((1-u)*angle)*(z0/norm0)+np.sin(u*angle)*(z1/norm1))/np.sin(angle)
    return ((1-u)*norm0+u*norm1)*direction
decoded=[];nfe=[]
for u in np.linspace(0,1,11):
    value,count=solve(slerp(u),1,0);decoded.append(value);nfe.append(count)
errors=[float(np.max(np.abs(decoded[i]-source[j]))) for i,j in ((0,0),(10,1))]
output={'model':'Equal-weight Gaussian mixture of 32 first MNIST training images','source':'https://yann.lecun.com/exdb/mnist/','indices':indices,'labels':[int(targets[i]) for i in indices], 'centers':centers.tolist(),'kernel_std':s0,'beta_min':.1,'beta_slope':4.9,'t0':0,'t1':1,'solver':'scipy.integrate.solve_ivp RK45','rtol':1e-6,'atol':1e-7,'encoding_nfe':enc_nfe,'decoding_nfe':nfe,'roundtrip_max_abs':errors,'angle':float(angle),'latent_norms':[float(norm0),float(norm1)],'source_images':np.array(source).tolist(),'latent_endpoints':np.array(z).tolist(),'decode_positions':np.linspace(0,1,11).tolist(),'decoded':np.array(decoded).tolist()}
Path('src/widgets/m19/l19/mnist-empirical-ode.json').write_text(json.dumps(output,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('indices',indices,'labels',output['labels'],'NFE encode',enc_nfe,'decode',nfe,'roundtrip maximum error',errors)
