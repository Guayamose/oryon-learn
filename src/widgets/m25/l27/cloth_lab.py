"""Tela de resortes y red de mensajes con enlaces de malla y mundo.

Ejecuta: python cloth_lab.py. Requiere NumPy y PyTorch. No descarga datos.
Las semillas de las trayectorias de entrenamiento y prueba son disjuntas.
"""
import numpy as np
import torch
from torch import nn

torch.manual_seed(8)
np.random.seed(8)
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
side, n, dt, radius = 6, 36, 0.01, 0.58
mesh = [(i*side+j, i*side+j+1) for i in range(side) for j in range(side-1)]
mesh += [(i*side+j, (i+1)*side+j) for i in range(side-1) for j in range(side)]
mesh = torch.tensor(mesh, dtype=torch.long, device=device)
src = torch.cat((mesh[:,0], mesh[:,1]))
dst = torch.cat((mesh[:,1], mesh[:,0]))
pin = torch.zeros(n, device=device, dtype=torch.bool)
pin[[0, side-1]] = True
gravity = torch.tensor([0., 0., -1.], device=device)


def initial(batch, seed):
    gen = torch.Generator(device=device).manual_seed(seed)
    y, x = torch.meshgrid(torch.arange(side, device=device), torch.arange(side, device=device), indexing='ij')
    base = torch.stack(((x-2.5)*0.25, (y-2.5)*0.25, torch.ones_like(x)*1.3), -1).float().reshape(1,n,3)
    offset = (torch.rand((batch,1,3), generator=gen, device=device)-0.5)*torch.tensor([.16,.16,.1], device=device)
    return base + offset, torch.zeros((batch,n,3),device=device)


def true_accel(x, v):
    r = x[:,mesh[:,1]]-x[:,mesh[:,0]]
    length = torch.linalg.vector_norm(r, dim=-1, keepdim=True).clamp_min(1e-8)
    speed = (r*(v[:,mesh[:,1]]-v[:,mesh[:,0]])).sum(-1,keepdim=True)/length
    force = (65*(length-0.25)+1.2*speed)*r/length
    a = gravity.expand_as(x).clone()
    a.index_add_(1,mesh[:,0],force); a.index_add_(1,mesh[:,1],-force)
    d = torch.linalg.vector_norm(x,dim=-1,keepdim=True).clamp_min(1e-8)
    a = a + 160*torch.relu(radius-d)*x/d
    a[:,pin] = 0
    return a


def advance(x,v,a):
    vn = (v+dt*a)*0.997
    vn = vn.masked_fill(pin[None,:,None],0)
    return x+dt*vn, vn


@torch.no_grad()
def data(batch, steps, seed):
    x,v=initial(batch,seed)
    xs,vs=[x],[v]
    for _ in range(steps):
        x,v=advance(x,v,true_accel(x,v)); xs.append(x); vs.append(v)
    return torch.stack(xs,1),torch.stack(vs,1)


def mlp(inp, out, hidden=64):
    return nn.Sequential(nn.Linear(inp,hidden),nn.SiLU(),nn.Linear(hidden,out))


class ClothNet(nn.Module):
    def __init__(self, hidden=64, depth=2):
        super().__init__()
        self.enc=mlp(4,hidden,hidden)
        self.world=nn.ModuleList([mlp(hidden+4,hidden,hidden) for _ in range(depth)])
        self.msg=nn.ModuleList([mlp(2*hidden+4,hidden,hidden) for _ in range(depth)])
        self.upd=nn.ModuleList([mlp(2*hidden,hidden,hidden) for _ in range(depth)])
        self.out=mlp(hidden,3,hidden)

    def forward(self,x,v,use_world=True):
        d=torch.linalg.vector_norm(x,dim=-1,keepdim=True).clamp_min(1e-8)
        # La esfera es el origen del marco local: la posición equivale a x_i - x_esfera.
        contact=(d<radius+0.12).to(x.dtype) if use_world else torch.zeros_like(d)
        pinned=pin[None,:,None].expand(x.shape[0],-1,-1).to(x.dtype)
        h=self.enc(torch.cat((v,pinned),-1))
        r=x[:,src]-x[:,dst]
        ef=torch.cat((r,torch.linalg.vector_norm(r,dim=-1,keepdim=True)),-1)
        for message,world_message,update in zip(self.msg,self.world,self.upd):
            m=message(torch.cat((h[:,src],h[:,dst],ef),-1))
            agg=torch.zeros_like(h).index_add(1,dst,m)
            # Una arista del centro de la esfera a cada vértice a menos de radius + margen.
            agg=agg+contact*world_message(torch.cat((h,x,d),-1))
            h=h+update(torch.cat((h,agg),-1))
        return self.out(h).masked_fill(pin[None,:,None],0)


def main():
    train_x,train_v=data(24,180,11)
    test_x,test_v=data(6,180,981)
    model=ClothNet().to(device)
    opt=torch.optim.Adam(model.parameters(),lr=1e-3)
    gen=torch.Generator(device=device).manual_seed(27)
    if device.type=='cuda': torch.cuda.reset_peak_memory_stats()
    for iteration in range(600):
        ids=torch.randint(24,(16,),generator=gen,device=device)
        times=torch.randint(0,176,(16,),generator=gen,device=device)
        x,v=train_x[ids,times],train_v[ids,times]
        loss=0
        for k in range(1,4):
            x,v=advance(x,v,model(x,v))
            # Aceleraciones equivalentes para no perder señal al multiplicar por dt².
            loss=loss+((v-train_v[ids,times+k])/dt).square().mean()
        opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(model.parameters(),10); opt.step()
        if iteration%100==0: print('iteración',iteration,'pérdida',round(loss.item(),5),flush=True)
    model.eval()
    with torch.no_grad():
        for world in (True,False):
            x,v=test_x[:,0],test_v[:,0]
            errors=[]
            for k in range(1,181):
                x,v=advance(x,v,model(x,v,use_world=world))
                if k in (20,60,120,180): errors.append((k,(x-test_x[:,k]).square().mean().sqrt().item()))
            print('contacto',world,'RMSE por horizonte',errors,flush=True)
    print('dispositivo',device,'pico CUDA MiB',torch.cuda.max_memory_allocated()/2**20 if device.type=='cuda' else 0,flush=True)


if __name__=='__main__': main()
