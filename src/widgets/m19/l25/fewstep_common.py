"""Maestro de rotación exacta y red NumPy en float64."""
import numpy as np

OMEGA=1.25
CENTERS=np.array([[-1.5,-.3],[-.3,1.5],[1.5,.3],[.3,-1.5]])

def data_sample(rng,n):
    return CENTERS[rng.integers(0,4,n)]+.3*rng.normal(size=(n,2))

def rotate(x,angle):
    c=np.cos(angle);s=np.sin(angle)
    return np.concatenate((c*x[:,0:1]-s*x[:,1:2],s*x[:,0:1]+c*x[:,1:2]),axis=1)

def state(x0,t):return rotate(x0,OMEGA*t*t)
def velocity(x,t):return 2*OMEGA*t*np.column_stack((-x[:,1],x[:,0]))

def initialize(seed,dim):
    r=np.random.default_rng(seed);h=32
    return [r.normal(scale=np.sqrt(1/dim),size=(dim,h)),np.zeros(h),
            r.normal(scale=np.sqrt(1/h),size=(h,h)),np.zeros(h),
            r.normal(scale=np.sqrt(1/h),size=(h,2)),np.zeros(2)]

def network(z,p):
    h1=np.tanh(z@p[0]+p[1]);h2=np.tanh(h1@p[2]+p[3])
    return h2@p[4]+p[5],(z,h1,h2)

def grad(cache,output_gradient,p):
    z,h1,h2=cache;d=output_gradient
    W3=h2.T@d;b3=d.sum(0)
    d=(d@p[4].T)*(1-h2*h2);W2=h1.T@d;b2=d.sum(0)
    d=(d@p[2].T)*(1-h1*h1)
    return [z.T@d,d.sum(0),W2,b2,W3,b3]

def adam(params,grads,moments,squares,step):
    for i,(p,g) in enumerate(zip(params,grads)):
        moments[i]=.9*moments[i]+.1*g;squares[i]=.999*squares[i]+.001*g*g
        p-=.002*(moments[i]/(1-.9**step))/(np.sqrt(squares[i]/(1-.999**step))+1e-8)

def consistency(x,t,p):
    out,cache=network(np.concatenate((x,t),axis=1),p)
    return x+t*out,cache

def meanfield(x,r,t,p):
    return network(np.concatenate((x,r,t),axis=1),p)

def exact_mean(x,r,t):
    # Media entre r y t; en la diagonal se usa el límite instantáneo.
    dt=t-r
    back=rotate(x,OMEGA*(r*r-t*t))
    return np.where(dt!=0,(x-back)/np.where(dt==0,1,dt),velocity(x,t))

# Gradiente direccional de la red frente al JVP central, sin precisión mixta.
probe=initialize(2500,4);r=np.full((6,1),.2);t=np.full((6,1),.7)
x=np.random.default_rng(2500).normal(size=(6,2));v=velocity(x,t)
inputs=np.concatenate((x,r,t),axis=1);direction=np.concatenate((v,np.zeros_like(r),np.ones_like(t)),axis=1)
_,(z,h1,h2)=network(inputs,probe)
j1=(direction@probe[0])*(1-h1*h1);j2=(j1@probe[2])*(1-h2*h2);analytic=j2@probe[4]
h=1e-5;jvp=(network(inputs+h*direction,probe)[0]-network(inputs-h*direction,probe)[0])/(2*h)
err=np.max(np.abs(jvp-analytic));assert err<1e-8
assert np.array_equal(consistency(x,np.zeros_like(t),initialize(2501,3))[0],x)
print(f'JVP central float64 frente a derivada analítica: error máximo {err:.2e}; condición de contorno exacta.')
