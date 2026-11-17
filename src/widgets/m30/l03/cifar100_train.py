"""Entrena ResNet pequeño y guarda logits separados para calibración conformal."""
import os
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torchvision.datasets import CIFAR100
torch.set_num_threads(2);torch.manual_seed(30);device='cuda' if torch.cuda.is_available() else 'cpu'
root=os.environ.get('ORYON_CIFAR100_ROOT','./data')
train=CIFAR100(root,train=True,download=True);test=CIFAR100(root,train=False,download=True)
rng=np.random.default_rng(30);ids=rng.permutation(len(train));tr,cal,val=ids[:20000],ids[20000:23000],ids[23000:24000];te=rng.choice(len(test),5000,replace=False)
def tensor(data,ids):return torch.tensor(data[ids].transpose(0,3,1,2),dtype=torch.float32)/255
X=tensor(train.data,tr);y=torch.tensor(np.asarray(train.targets)[tr]);Xcal=tensor(train.data,cal);ycal=np.asarray(train.targets)[cal];Xval=tensor(train.data,val);yval=np.asarray(train.targets)[val];Xtest=tensor(test.data,te);ytest=np.asarray(test.targets)[te]
class Block(nn.Module):
    def __init__(self,cin,cout,stride):
        super().__init__();self.a=nn.Conv2d(cin,cout,3,stride,1,bias=False);self.b=nn.Conv2d(cout,cout,3,1,1,bias=False);self.n1=nn.BatchNorm2d(cout);self.n2=nn.BatchNorm2d(cout)
        self.skip=nn.Identity() if stride==1 and cin==cout else nn.Sequential(nn.AvgPool2d(stride),nn.Conv2d(cin,cout,1,bias=False))
    def forward(self,x):return F.relu(self.n2(self.b(F.relu(self.n1(self.a(x)))))+self.skip(x))
class ResNet(nn.Module):
    def __init__(self):
        super().__init__();self.conv=nn.Conv2d(3,32,3,1,1,bias=False);self.bn=nn.BatchNorm2d(32)
        self.blocks=nn.Sequential(Block(32,32,1),Block(32,64,2),Block(64,128,2));self.out=nn.Linear(128,100)
    def forward(self,x):return self.out(self.blocks(F.relu(self.bn(self.conv((x-.5)/.5)))).mean((2,3)))
model=ResNet().to(device);opt=torch.optim.Adam(model.parameters(),lr=.001,weight_decay=.0001);gen=torch.Generator().manual_seed(30)
for epoch in range(10):
    model.train();order=torch.randperm(len(X),generator=gen)
    for ids in order.split(128):
        opt.zero_grad();logits=model(X[ids].to(device));loss=F.cross_entropy(logits,y[ids].to(device));loss.backward();opt.step()
    print('época',epoch+1,'pérdida último lote',float(loss.detach()),flush=True)
model.eval()
def logits(images):
    with torch.no_grad():return torch.cat([model(xx.to(device)).cpu() for xx in images.split(256)]).numpy()
zc=logits(Xcal);zv=logits(Xval);zt=logits(Xtest)
np.savez('cifar100_logits.npz',cal=zc,ycal=ycal,val=zv,yval=yval,test=zt,ytest=ytest)
torch.save(model.state_dict(),'resnet-cifar100.pt')
print('dispositivo',device,'entrenamiento/calibración/temperatura/test',len(tr),len(cal),len(val),len(te),'exactitud test',float(np.mean(zt.argmax(1)==ytest)))
