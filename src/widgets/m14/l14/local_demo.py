"""Autodiferenciación PyTorch y actualización EKF de FilterPy."""
import torch
from torch.func import jacrev
from filterpy.kalman import ExtendedKalmanFilter
torch.set_default_dtype(torch.float64)
u=np.array([.25,.08]);beacon=np.array([2.,8.])
def torch_motion(x):
    return torch.stack((x[0]+u[0]*torch.cos(x[2]),
                        x[1]+u[0]*torch.sin(x[2]),
                        torch.atan2(torch.sin(x[2]+u[1]),torch.cos(x[2]+u[1]))))
def torch_observe(x):
    dx=beacon[0]-x[0];dy=beacon[1]-x[1]
    angle=torch.atan2(dy,dx)-x[2]
    return torch.stack((torch.sqrt(dx*dx+dy*dy),torch.atan2(torch.sin(angle),torch.cos(angle))))
def jmotion(x):return jacrev(torch_motion)(torch.tensor(x)).detach().numpy()
def jobserve(x):return jacrev(torch_observe)(torch.tensor(x)).detach().numpy()
def htorch(x):return torch_observe(torch.tensor(x)).detach().numpy()
sample=np.array([1.,2.,.3])
print('errores jacrev F/H:',np.max(abs(jmotion(sample)-motion_jac(sample,u))),
      np.max(abs(jobserve(sample)-observe_jac(sample,beacon))))
rng=np.random.default_rng(6);Q=np.diag([.02**2,.02**2,.01**2]);R=np.diag([.15**2,.05**2])
m=np.zeros(3);P=np.diag([.25**2,.25**2,.2**2]);truth=np.array([.1,-.1,.12])
mx=m.copy();Px=P.copy();lib=ExtendedKalmanFilter(dim_x=3,dim_z=2);lib.R=R
for _ in range(20):
    truth=motion(truth,u)+rng.multivariate_normal(np.zeros(3),Q);truth[2]=wrap(truth[2])
    y=observe(truth,beacon)+rng.multivariate_normal(np.zeros(2),R);y[1]=wrap(y[1])
    m,P=ekf_step(m,P,u,y,beacon,Q,R)
    F=jmotion(mx);mx=torch_motion(torch.tensor(mx)).detach().numpy()
    Px=F@Px@F.T+Q
    lib.x=mx.copy();lib.P=Px.copy()
    lib.update(y,HJacobian=jobserve,Hx=htorch,residual=delta_obs)
    mx=lib.x.copy();mx[2]=wrap(mx[2]);Px=lib.P.copy()
print('error máximo FilterPy/autodiff estado y covarianza:',
      np.max(abs(delta_state(mx,m))),np.max(abs(Px-P)))
assert np.allclose(mx,m,atol=1e-8) and np.allclose(Px,P,atol=1e-8)
