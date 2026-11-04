"""Denoiser empírico VE y dos controles analíticos."""
import numpy as np

def ring_sample(rng,n):
    theta=rng.uniform(0,2*np.pi,n);radius=2+.12*rng.normal(size=n)
    return np.stack((radius*np.cos(theta),radius*np.sin(theta)),axis=1)

train_pool=ring_sample(np.random.default_rng(2701),2000)
test_data=ring_sample(np.random.default_rng(2702),512)
points=train_pool[:20]

def center_mean(x,sigma,points,bandwidth=0.):
    variance=sigma*sigma+bandwidth*bandwidth
    delta=x[:,None,:]-points[None,:,:]
    logits=-(delta*delta).sum(axis=-1)/(2*variance)
    logits-=logits.max(axis=1,keepdims=True)
    weights=np.exp(logits);weights/=weights.sum(axis=1,keepdims=True)
    return weights@points

def denoise(x,sigma,points,bandwidth=0.):
    center=center_mean(x,sigma,points,bandwidth)
    v=bandwidth*bandwidth
    return (v*x+sigma*sigma*center)/(v+sigma*sigma)

def local_denoise(x,sigma,points):
    # Producto de marginales por coordenada, no una CNN entrenada.
    delta=x[:,None,:]-points[None,:,:]
    logits=-(delta*delta)/(2*sigma*sigma)
    logits-=logits.max(axis=1,keepdims=True)
    weights=np.exp(logits);weights/=weights.sum(axis=1,keepdims=True)
    return (weights*points[None,:,:]).sum(axis=1)

def ddim(start,grid,model):
    x=start.copy()
    for sigma,next_sigma in zip(grid[:-1],grid[1:]):
        D=model(x,sigma)
        x=D+(next_sigma/sigma)*(x-D)
    return x

def nearest(x,points):return np.sqrt(((x[:,None,:]-points[None,:,:])**2).sum(-1).min(axis=1))

# Identidad de Tweedie y suma de pesos verificadas de forma independiente.
x=np.array([[.2,-.4],[1.1,1.3]]);sigma=.6;h=1e-5
def log_density(x):
    z=-((x[:,None,:]-points[None,:,:])**2).sum(-1)/(2*sigma*sigma)
    peak=z.max(axis=1,keepdims=True)
    return peak[:,0]+np.log(np.exp(z-peak).mean(axis=1))
score=np.column_stack([(log_density(x+np.eye(2)[j]*h)-log_density(x-np.eye(2)[j]*h))/(2*h) for j in range(2)])
error=np.max(np.abs(denoise(x,sigma,points)-(x+sigma*sigma*score)))
assert error<1e-8
print(f'Denoiser y Tweedie: error de diferencias finitas {error:.2e}.')
print('Datos: 20 primeros puntos de un anillo 2D; 2000 candidatos train y 512 test de semillas independientes.')
