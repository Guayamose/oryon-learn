"""Gradiente automático, comparación y ventana con checkpointing en GPU."""
import time
import torch
from torch.utils.checkpoint import checkpoint
torch.set_default_dtype(torch.float64)


def torch_l96(x):
    return (torch.roll(x,-1)-torch.roll(x,2))*torch.roll(x,1)-x+8


def torch_rk4(x,dt):
    k1=torch_l96(x);k2=torch_l96(x+dt*k1/2)
    k3=torch_l96(x+dt*k2/2);k4=torch_l96(x+dt*k3)
    return x+dt*(k1+2*k2+2*k3+k4)/6


def torch_cost(x,xb,B,obs,dt,checkpointed=False):
    L=torch.linalg.cholesky(B)
    z=torch.linalg.solve_triangular(L,(x-xb)[:,None],upper=False)
    val=.5*torch.sum(z*z);state=x;step=0
    for t,idx,y,var in obs:
        while step<t:
            state=(checkpoint(torch_rk4,state,dt,use_reentrant=False)
                   if checkpointed else torch_rk4(state,dt))
            step+=1
        val=val+.5*torch.sum((state[idx]-y)**2)/var
    return val


rng=np.random.default_rng(3);n=40;dt=.05
xb=rng.normal(size=n);x0=xb+rng.normal(0,.1,n);B=np.eye(n)*2
idx=np.arange(0,n,4);obs=[(2,idx,rng.normal(size=len(idx)),1.),(5,idx,rng.normal(size=len(idx)),1.)]
start=time.perf_counter()
manual_value,manual_gradient=cost_gradient(x0,xb,cho_factor(B),obs,dt)
manual_time=time.perf_counter()-start
tobs=[(t,torch.tensor(i),torch.tensor(y),v) for t,i,y,v in obs]
x=torch.tensor(x0,requires_grad=True)
start=time.perf_counter()
loss=torch_cost(x,torch.tensor(xb),torch.tensor(B),tobs,dt)
loss.backward();auto_time=time.perf_counter()-start
print('diferencia valor y gradiente:',abs(loss.item()-manual_value),
      np.max(abs(x.grad.detach().numpy()-manual_gradient)))
print('tiempos manual y autograd CPU (s):',manual_time,auto_time)
assert np.allclose(x.grad.detach().numpy(),manual_gradient,atol=1e-9)

if torch.cuda.is_available():
    device='cuda';n=1000
    x=torch.full((n,),8.,device=device,requires_grad=True)
    xb=x.detach().clone();target=torch.full((n,),8.1,device=device)
    torch.cuda.reset_peak_memory_stats();torch.cuda.synchronize();start=time.perf_counter()
    state=x
    for _ in range(40):
        state=checkpoint(torch_rk4,state,.01,use_reentrant=False)
    loss=.5*torch.mean((state-target)**2)+.5*torch.mean((x-xb)**2)
    loss.backward();torch.cuda.synchronize()
    print('GPU 1000 variables, 40 pasos, checkpoint por paso: pérdida, segundos, pico bytes:',
          loss.item(),time.perf_counter()-start,torch.cuda.max_memory_allocated())
    assert torch.isfinite(x.grad).all()
else:
    print('GPU no disponible: la demostración GPU queda pendiente.')
