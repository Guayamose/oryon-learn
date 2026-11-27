"""Genera Grad-CAM y verifica IG frente a Captum para ResNet-18 de m30-l06.

Ejecutar después del laboratorio 30.6: python cifar_generate.py --checkpoint
ood_runs/resnet18-11-oe0.pt --data ood_data --json gradcam-data.json --image cifar.png
Requiere torch, torchvision, Pillow, NumPy y Captum. Descarga CIFAR-10 si falta.
"""
import argparse,hashlib,json
from pathlib import Path
import numpy as np
from PIL import Image
import torch
from torch import nn
from torch.nn import functional as F
from torchvision import datasets,models,transforms
from captum.attr import LayerGradCam,IntegratedGradients

parser=argparse.ArgumentParser()
parser.add_argument('--checkpoint',required=True);parser.add_argument('--data',default='ood_data')
parser.add_argument('--json',required=True);parser.add_argument('--image',required=True)
parser.add_argument('--index',type=int,default=0);args=parser.parse_args()
class Net(nn.Module):
    def __init__(self):
        super().__init__();self.body=models.resnet18(weights=None)
        self.body.conv1=nn.Conv2d(3,64,3,stride=1,padding=1,bias=False)
        self.body.maxpool=nn.Identity();self.head=nn.Linear(self.body.fc.in_features,10);self.body.fc=nn.Identity()
    def forward(self,x):
        h=self.body(x);return self.head(h),h

checkpoint=Path(args.checkpoint); sha=hashlib.sha256(checkpoint.read_bytes()).hexdigest()
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu');print('dispositivo',device,flush=True)
net=Net().to(device);net.load_state_dict(torch.load(checkpoint,map_location=device,weights_only=True));net.eval()
ds=datasets.CIFAR10(args.data,train=False,download=True,transform=transforms.ToTensor())
x,label=ds[args.index]; x=x.unsqueeze(0).to(device)
Image.fromarray(ds.data[args.index]).save(args.image)
with torch.no_grad(): logits,_=net(x); predicted=int(logits.argmax(1).item())
layers={'layer1':net.body.layer1[-1],'layer2':net.body.layer2[-1],
        'layer3':net.body.layer3[-1],'layer4':net.body.layer4[-1]}
def forward(z):return net(z)[0]
def own_cam(layer,target):
    saved={}
    def capture(module,inputs,output): saved['a']=output;output.retain_grad()
    handle=layer.register_forward_hook(capture)
    try:
        net.zero_grad(set_to_none=True); logits=forward(x); logits[0,target].backward()
        a=saved['a'];weights=a.grad.mean(dim=(2,3),keepdim=True)
        return torch.relu((weights*a).sum(dim=1,keepdim=True)).detach()
    finally:handle.remove()
maps={}; shapes={}; max_difference=0.
for name,layer in layers.items():
    maps[name]=[]
    for target in range(10):
        local=own_cam(layer,target)
        shapes[name]=list(local.shape[-2:])
        reference=LayerGradCam(forward,layer).attribute(x,target=target,relu_attributions=True).detach()
        max_difference=max(max_difference,float(torch.max(torch.abs(local-reference)).cpu()))
        up=F.interpolate(local,size=(32,32),mode='bilinear',align_corners=False)[0,0]
        if float(up.max())>0:up=up/up.max()
        maps[name].append(np.round(up.cpu().numpy(),4).reshape(-1).tolist())

# Regla trapezoidal propia: 256 intervalos, con lote de puntos por memoria.
base=torch.zeros_like(x);delta=x-base;n=256;gradients=[]
for alpha in torch.linspace(0,1,n+1,device=device):
    z=(base+alpha*delta).detach().requires_grad_(True)
    value=forward(z)[0,predicted]
    gradients.append(torch.autograd.grad(value,z)[0].detach())
g=torch.stack(gradients);g[0]*=.5;g[-1]*=.5
own_ig=delta*g.sum(0)/n
captum_ig=IntegratedGradients(forward).attribute(x,baselines=base,target=predicted,n_steps=257,method='riemann_trapezoid',internal_batch_size=8)
with torch.no_grad(): difference=(forward(x)[0,predicted]-forward(base)[0,predicted]).item()
own_error=float(own_ig.sum().item()-difference); captum_error=float(captum_ig.sum().item()-difference)
ig_difference=float(torch.max(torch.abs(own_ig-captum_ig)).cpu())
payload={'index':args.index,'label':int(label),'prediction':predicted,'classes':ds.classes,'checkpoint_sha256':sha,'device':str(device),
         'layers':list(layers),'shapes':shapes,'maps':maps,'cam_max_difference':max_difference,
         'ig_own_residual':own_error,'ig_captum_residual':captum_error,'ig_max_difference':ig_difference}
Path(args.json).write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('checkpoint sha256',sha,'imagen',args.index,'etiqueta',label,'predicción',predicted)
print('máxima diferencia CAM propio/Captum',max_difference)
print('residuos IG propio/Captum',own_error,captum_error,'diferencia máxima',ig_difference)
