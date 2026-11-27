"""Control algebraico de DDIM y normalización; no entrena una política."""
import torch
from diffusion_model import cosine_alphas,ddim

torch.set_num_threads(2)
a=cosine_alphas(100); schedule=torch.linspace(99,0,10).round().long()
assert bool(torch.all(schedule[1:]<schedule[:-1])) and int(schedule[0])==99 and int(schedule[-1])==0
seed=1307;g=torch.Generator().manual_seed(seed);initial=torch.randn((2,16,2),generator=g)
clean=torch.linspace(-.9,.9,64).reshape(2,16,2)
epsilon=(initial-a[-1].sqrt()*clean)/(1-a[-1]).sqrt()
class Oracle(torch.nn.Module):
    def forward(self,x,t,image,state):return epsilon

final,trace=ddim(Oracle(),torch.zeros(2,3,96,96),torch.zeros(2,2),a,16,2,10,
                 torch.Generator().manual_seed(seed),return_trace=True)
expected=[initial]+[(a[t].sqrt()*clean+(1-a[t]).sqrt()*epsilon) for t in schedule[1:]]+[clean]
err=(trace-torch.stack(expected)).abs().amax().item()
print('índices',schedule.tolist(),'máximo error en toda la trayectoria',err,'error final',float((final-clean).abs().max()))
assert err<3e-4
low=torch.tensor([15.,23.]);high=torch.tensor([497.,490.]);actions=torch.tensor([[15.,23.],[321.4,275.2],[497.,490.]])
norm=2*(actions-low)/(high-low)-1;restored=(norm+1)*(high-low)/2+low
print('normalización/restauración error máximo mm',float((actions-restored).abs().max()))
assert torch.allclose(actions,restored,rtol=1e-6,atol=1e-5)
