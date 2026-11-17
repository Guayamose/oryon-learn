"""CIFAR-10, ResNet pequeño, ensembles/MC dropout/SNGP y DDU.

Ensayo reducido, no reproducción numérica del benchmark de Ovadia et al.
Descarga datos oficiales con torchvision si no existen en ORYON_CIFAR_ROOT.
"""
import os,json,math,time
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torch.nn.utils.parametrizations import spectral_norm
from torchvision.datasets import CIFAR10
from sklearn.metrics import roc_auc_score

torch.set_num_threads(2);device='cuda' if torch.cuda.is_available() else 'cpu'
root=os.environ.get('ORYON_CIFAR_ROOT','./data')
train=CIFAR10(root,train=True,download=True);test=CIFAR10(root,train=False,download=True)
rng=np.random.default_rng(30);it=rng.choice(len(train),6000,replace=False);iv=rng.choice(len(test),1000,replace=False)
X=torch.tensor(train.data[it].transpose(0,3,1,2),dtype=torch.float32)/255;y=torch.tensor(np.asarray(train.targets)[it],dtype=torch.long)
Xt=torch.tensor(test.data[iv].transpose(0,3,1,2),dtype=torch.float32)/255;yt=np.asarray(test.targets)[iv]
noise=torch.tensor(np.random.default_rng(90).normal(size=Xt.shape),dtype=torch.float32)
print('device',device,'torch',torch.__version__,'train',len(X),'test',len(Xt),flush=True)

def conv(cin,cout,stride=1,spectral=False):
    layer=nn.Conv2d(cin,cout,3,stride,1,bias=False)
    return spectral_norm(layer) if spectral else layer
class Block(nn.Module):
    def __init__(self,cin,cout,stride,spectral):
        super().__init__();self.a=conv(cin,cout,stride,spectral);self.b=conv(cout,cout,1,spectral)
        self.n1=nn.BatchNorm2d(cout);self.n2=nn.BatchNorm2d(cout)
        self.skip=nn.Identity() if stride==1 and cin==cout else nn.Sequential(nn.AvgPool2d(stride),nn.Conv2d(cin,cout,1,bias=False))
    def forward(self,x):return F.relu(self.n2(self.b(F.relu(self.n1(self.a(x)))))+self.skip(x))
class Net(nn.Module):
    def __init__(self,drop=0.,gp=False):
        super().__init__();self.gp=gp;self.input=conv(3,16,1,gp);self.bn=nn.BatchNorm2d(16)
        self.blocks=nn.Sequential(Block(16,16,1,gp),Block(16,32,2,gp),Block(32,64,2,gp));self.drop=nn.Dropout(drop)
        if gp:
            self.register_buffer('omega',torch.randn(64,128));self.register_buffer('phase',2*math.pi*torch.rand(128));self.out=nn.Linear(128,10)
        else:self.out=nn.Linear(64,10)
    def features(self,x):
        x=(x-.5)/.5;return self.drop(self.blocks(F.relu(self.bn(self.input(x)))).mean((2,3)))
    def rff(self,h):return math.sqrt(2/128)*torch.cos(h@self.omega+self.phase)
    def forward(self,x):
        h=self.features(x);return self.out(self.rff(h) if self.gp else h)

def fit(seed,drop=0.,gp=False):
    torch.manual_seed(seed);model=Net(drop,gp).to(device);opt=torch.optim.Adam(model.parameters(),lr=.001,weight_decay=.0001)
    gen=torch.Generator().manual_seed(seed)
    for epoch in range(3):
        model.train();order=torch.randperm(len(X),generator=gen)
        for ids in order.split(128):
            xx=X[ids].to(device);yy=y[ids].to(device);opt.zero_grad();loss=F.cross_entropy(model(xx),yy);loss.backward();opt.step()
    model.eval();return model

def feature_matrix(model,images):
    model.eval();out=[]
    with torch.no_grad():
        for xx in images.split(256):out.append(model.features(xx.to(device)).cpu())
    return torch.cat(out)
def gp_cov(model):
    h=feature_matrix(model,X).to(device);phi=model.rff(h)
    # Gaussian-observation precision surrogate; not full multinomial Hessian.
    precision=torch.eye(phi.shape[1],device=device)+phi.T@phi
    return torch.linalg.inv(precision)
def predict(model,images,mc=1,cov=None):
    model.eval()
    if mc>1:model.drop.train()
    outputs=[]
    with torch.no_grad():
        for _ in range(mc):
            chunks=[]
            for xx in images.split(256):
                xx=xx.to(device)
                if cov is None:logits=model(xx)
                else:
                    h=model.features(xx);phi=model.rff(h);logits=model.out(phi)
                    var=torch.sum((phi@cov)*phi,dim=1);logits=logits/torch.sqrt(1+math.pi*var[:,None]/8)
                chunks.append(logits.softmax(-1).cpu())
            outputs.append(torch.cat(chunks))
    model.eval();return torch.stack(outputs).mean(0).numpy()

def metrics(p,y):
    p=np.clip(p,1e-12,1);pred=p.argmax(1);conf=p.max(1);correct=pred==y;n=len(y)
    ece=0.
    for j in range(10):
        mask=(conf>=j/10)&((conf<(j+1)/10) if j<9 else (conf<=1))
        if mask.any():ece+=mask.mean()*abs(correct[mask].mean()-conf[mask].mean())
    order=np.argsort(-conf,kind='stable');risk=np.cumsum(~correct[order])/np.arange(1,n+1)
    onehot=np.eye(10)[y]
    return {'accuracy':float(correct.mean()),'nll':float(-np.log(p[np.arange(n),y]).mean()),'brier':float(np.mean(np.sum((p-onehot)**2,axis=1))),'ece':float(ece),'aurc':float(risk.mean())}
def ddu(model,images):
    h=feature_matrix(model,X).numpy();z=feature_matrix(model,images).numpy();d=h.shape[1];logs=[]
    for c in range(10):
        a=h[y.numpy()==c];mean=a.mean(0);cov=np.cov(a.T)+.01*np.eye(d);L=np.linalg.cholesky(cov);r=np.linalg.solve(L,(z-mean).T)
        logs.append(-.5*np.sum(r*r,axis=0)-np.log(np.diag(L)).sum()+np.log(len(a)/len(h)))
    values=np.stack(logs,axis=1);m=values.max(1);return m+np.log(np.exp(values-m[:,None]).sum(1))
def corrupted(kind,s):
    if kind=='gauss':return torch.clamp(Xt+[0,.05,.10,.15,.20,.30][s]*noise,0,1)
    return torch.clamp((Xt-.5)*[1,.8,.6,.4,.25,.1][s]+.5,0,1)

results={}
for seed in (30,31,32):
    t=time.time();ensemble=[fit(seed*10+i) for i in range(5)];drop=fit(seed*10+8,drop=.2);gp=fit(seed*10+9,gp=True);cov=gp_cov(gp)
    result={}
    for kind in ('gauss','contraste'):
        result[kind]={}
        for severity in range(6):
            xx=corrupted(kind,severity)
            pred={'ensemble':np.mean([predict(m,xx) for m in ensemble],axis=0),'dropout':predict(drop,xx,mc=10),'sngp':predict(gp,xx,cov=cov)}
            result[kind][str(severity)]={name:metrics(p,yt) for name,p in pred.items()}
    clean=ddu(gp,Xt);shift=ddu(gp,corrupted('gauss',5))
    result['ddu_auroc']=float(roc_auc_score(np.r_[np.zeros(len(clean)),np.ones(len(shift))],np.r_[-clean,-shift]))
    results[str(seed)]=result
    print('semilla',seed,'segundos',round(time.time()-t,1),'DDU AUROC ruido 5',result['ddu_auroc'],'limpio',result['gauss']['0'],flush=True)
    with open('cifar_results.json','w',encoding='utf-8') as f:json.dump(results,f)
    del ensemble,drop,gp,cov
    if device=='cuda':torch.cuda.empty_cache()
print('memoria máxima GPU MB',torch.cuda.max_memory_allocated()/1e6 if device=='cuda' else 0)
