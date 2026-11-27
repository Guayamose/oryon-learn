"""Segmentación de mallas humanas en dos discretizaciones.

Requiere NumPy, SciPy, PyTorch, trimesh, fast-simplification y potpourri3d.
Antes ejecuta fetch_human.py con el manifiesto y usa --data para su directorio.
Las etiquetas por cara se transfieren por centro más cercano, una aproximación.
"""
import argparse, json
from pathlib import Path
import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import eigsh
from scipy.spatial import cKDTree
import trimesh
import potpourri3d as pp3d
import torch
from torch import nn

parser=argparse.ArgumentParser();parser.add_argument('--data',default='datos_humanos');args=parser.parse_args()
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
torch.manual_seed(42);np.random.seed(42)
manifest=json.loads(Path(__file__).with_name('human_manifest.json').read_text(encoding='utf-8'))
root=Path(args.data)


def prepare(obj,face_count):
    mesh=trimesh.load_mesh(str(obj),process=False)
    labels=np.array(json.loads(obj.with_suffix('.json').read_text(encoding='utf-8'))['sub_labels'],int)-1
    if len(mesh.faces)!=len(labels):raise ValueError('Etiquetas y caras no coinciden')
    origin=mesh.vertices.mean(0); scale=np.linalg.norm(mesh.vertices.max(0)-mesh.vertices.min(0))
    original_vertices=(mesh.vertices-origin)/scale
    original_centers=original_vertices[mesh.faces].mean(1)
    simple=mesh.simplify_quadric_decimation(face_count=face_count)
    V=(simple.vertices-origin)/scale; F=np.asarray(simple.faces,int)
    labels=labels[cKDTree(original_centers).query(V[F].mean(1))[1]]
    p=V[F];cross=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0]);twice=np.linalg.norm(cross,axis=1)
    if np.any(twice<1e-12):raise ValueError('Cara degenerada')
    area=twice/2;normal=cross/twice[:,None]
    grads=np.stack((np.cross(normal,p[:,2]-p[:,1]),np.cross(normal,p[:,0]-p[:,2]),np.cross(normal,p[:,1]-p[:,0])),axis=1)/twice[:,None,None]
    mass=np.zeros(len(V));votes=np.zeros((len(V),8))
    for j in range(3):
        np.add.at(mass,F[:,j],area/3)
        np.add.at(votes,(F[:,j],labels),area/3)
    if np.any(mass<=0):raise ValueError('Vértice aislado')
    vertex_labels=votes.argmax(1)
    L=pp3d.cotan_laplacian(V,F)
    values,vectors=eigsh(L,k=min(24,len(V)-2),M=sp.diags(mass),sigma=-1e-8,which='LM')
    order=np.argsort(values);values=np.maximum(values[order],0);vectors=vectors[:,order]
    times=np.geomspace(0.01,0.5,8)
    hks=np.maximum((vectors*vectors)@np.exp(-values[:,None]*times),1e-12)
    feat=np.log(hks);feat=(feat-feat.mean(0))/(feat.std(0)+1e-6)
    edge=np.concatenate((F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]))
    edge=np.unique(np.sort(edge,axis=1),axis=0)
    edge=np.concatenate((edge,edge[:,::-1]))
    def tensor(x,dtype=torch.float32):return torch.tensor(x,device=device,dtype=dtype)
    return dict(x=tensor(feat),mass=tensor(mass),phi=tensor(vectors),lam=tensor(values),
                face=tensor(F,torch.long),area=tensor(area),grads=tensor(grads),
                edge=tensor(edge,torch.long),y=tensor(vertex_labels,torch.long))


def mlp(i,o):return nn.Sequential(nn.Linear(i,32),nn.ReLU(),nn.Linear(32,o))


class IntrinsicNet(nn.Module):
    def __init__(self):
        super().__init__();self.first=nn.Linear(8,32);self.times=nn.Parameter(torch.full((2,32),-3.))
        self.blocks=nn.ModuleList([mlp(96,32) for _ in range(2)]);self.last=nn.Linear(32,8)

    def forward(self,d):
        h=self.first(d['x'])
        for k,block in enumerate(self.blocks):
            coeff=d['phi'].T@(d['mass'][:,None]*h)
            decay=torch.exp(-d['lam'][:,None]*nn.functional.softplus(self.times[k])[None,:])
            diffusion=d['phi']@(decay*coeff)
            face_grad=torch.einsum('fkd,fkh->fdh',d['grads'],h[d['face']])
            vertex_grad=torch.zeros(len(h),3,h.shape[1],device=device)
            for j in range(3):vertex_grad.index_add_(0,d['face'][:,j],d['area'][:,None,None]*face_grad/3)
            vertex_grad=vertex_grad/d['mass'][:,None,None]
            magnitude=torch.linalg.vector_norm(vertex_grad,dim=1)
            h=h+block(torch.cat((h,diffusion,magnitude),-1))
        return self.last(h)


class UniformNet(nn.Module):
    def __init__(self):
        super().__init__();self.first=nn.Linear(8,32);self.blocks=nn.ModuleList([mlp(64,32) for _ in range(2)]);self.last=nn.Linear(32,8)

    def forward(self,d):
        h=self.first(d['x']);src,dst=d['edge'].T
        for block in self.blocks:
            agg=torch.zeros_like(h).index_add(0,dst,h[src]);count=torch.zeros(len(h),device=device).index_add(0,dst,torch.ones(len(src),device=device))
            h=h+block(torch.cat((h,agg/count.clamp_min(1)[:,None]),-1))
        return self.last(h)


def metrics(model,shapes):
    confusion=np.zeros((8,8),dtype=np.float64)
    with torch.no_grad():
        for d in shapes:
            pred=model(d).argmax(-1).cpu().numpy();y=d['y'].cpu().numpy();mass=d['mass'].cpu().numpy()
            np.add.at(confusion,(y,pred),mass)
    acc=np.trace(confusion)/confusion.sum();union=confusion.sum(0)+confusion.sum(1)-np.diag(confusion)
    valid=union>0;miou=np.mean(np.diag(confusion)[valid]/union[valid])
    return float(acc),float(miou)


def main():
    objects=[root/e['name'] for e in manifest['files'] if e['name'].endswith('.obj')]
    train=[p for p in objects if '/train/' in p.as_posix()];test=[p for p in objects if '/test/' in p.as_posix()]
    if len(train)!=32 or len(test)!=8:raise ValueError('Faltan mallas del manifiesto')
    print('dispositivo',device,'entrenamiento',len(train),'prueba',len(test),flush=True)
    train_data=[prepare(p,256) for p in train]
    test_low=[prepare(p,256) for p in test];test_high=[prepare(p,1024) for p in test]
    print('preprocesamiento completo',flush=True)
    for cls in (IntrinsicNet,UniformNet):
        torch.manual_seed(42);model=cls().to(device);opt=torch.optim.Adam(model.parameters(),lr=0.001)
        for epoch in range(35):
            model.train();total=0.
            for i in np.random.permutation(len(train_data)):
                d=train_data[i];logits=model(d)
                losses=nn.functional.cross_entropy(logits,d['y'],reduction='none')
                loss=(losses*d['mass']).sum()/d['mass'].sum()
                opt.zero_grad();loss.backward();nn.utils.clip_grad_norm_(model.parameters(),10);opt.step();total+=loss.item()
            if epoch%10==0:print(cls.__name__,'época',epoch,'pérdida',total/len(train_data),flush=True)
        model.eval()
        print(cls.__name__,'test 256 caras exactitud/mIoU',metrics(model,test_low),flush=True)
        print(cls.__name__,'test 1024 caras exactitud/mIoU',metrics(model,test_high),flush=True)


if __name__=='__main__':main()
