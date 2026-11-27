"""TracIn y TRAK proyectado en imágenes reales de sklearn digits.

Uso: python image_attribution.py --output image-attribution.json
La ejecución completa ajusta un ResNet-18 pequeño sobre 160 imágenes de dígitos
0/1, reserva 40 para prueba, voltea 5% de etiquetas de entrenamiento y entrena
32 modelos de subconjuntos para LDS. Traza solo la cabeza lineal, no toda la red.
Requiere PyTorch, torchvision, NumPy, SciPy y scikit-learn.
"""
import argparse,copy,json,random
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torch.func import functional_call,grad,vmap
from torchvision import models
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
from scipy.stats import spearmanr

parser=argparse.ArgumentParser();parser.add_argument('--output',default='image-attribution.json');args=parser.parse_args()
rng=np.random.default_rng(51);all_data=load_digits();keep=(all_data.target<2)
X=all_data.images[keep].astype(np.float32)/16.;y=all_data.target[keep].astype(np.int64)
Xtrain,Xtest,ytrain,ytest=train_test_split(X,y,train_size=160,test_size=40,stratify=y,random_state=51)
poison=rng.choice(160,size=8,replace=False); observed=ytrain.copy();observed[poison]=1-observed[poison]
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
Xt=torch.as_tensor(Xtrain[:,None],device=device);yt=torch.as_tensor(observed,device=device)
Xq=torch.as_tensor(Xtest[:1,None],device=device);yq=torch.as_tensor(ytest[:1],device=device)
class Net(nn.Module):
    def __init__(self):
        super().__init__();self.body=models.resnet18(weights=None)
        self.body.conv1=nn.Conv2d(1,64,3,stride=1,padding=1,bias=False);self.body.maxpool=nn.Identity()
        self.head=nn.Linear(512,2);self.body.fc=nn.Identity()
    def forward(self,x):return self.head(self.body(x))

def train(indices,seed,epochs=5,save=False):
    random.seed(seed);np.random.seed(seed);torch.manual_seed(seed);torch.cuda.manual_seed_all(seed)
    model=Net().to(device);optimizer=torch.optim.SGD(model.parameters(),lr=.03,momentum=.9,weight_decay=1e-4)
    states=[]; generator=torch.Generator(device='cpu').manual_seed(seed)
    for epoch in range(epochs):
        model.train();perm=torch.randperm(len(indices),generator=generator).numpy()
        for start in range(0,len(perm),32):
            ids=np.asarray(indices)[perm[start:start+32]]
            optimizer.zero_grad(set_to_none=True);loss=F.cross_entropy(model(Xt[ids]),yt[ids]);loss.backward();optimizer.step()
        if save:states.append(copy.deepcopy(model.state_dict()))
    model.eval();return model,states

def features(model,rows):
    model.eval();out=[]
    with torch.no_grad():
        for part in rows.split(64):out.append(model.body(part))
    return torch.cat(out)

def head_gradients(model,h,labels,kind):
    params=dict(model.head.named_parameters())
    def scalar(p,feat,label):
        logits=functional_call(model.head,p,(feat.unsqueeze(0),))[0]
        one_hot=torch.stack((1-label,label)).to(logits.dtype)
        if kind=='loss':return -(F.log_softmax(logits,dim=0)*one_hot).sum()
        return (logits*(2*one_hot-1)).sum()
    grads=vmap(grad(scalar),in_dims=(None,0,0))(params,h,labels)
    return torch.cat([grads['weight'].flatten(1),grads['bias'].flatten(1)],dim=1).detach()

original,states=train(np.arange(160),17,save=True)
with torch.no_grad():
    test_acc=float((original(torch.as_tensor(Xtest[:,None],device=device)).argmax(1).cpu().numpy()==ytest).mean())
trace=np.zeros(160);self_score=np.zeros(160)
for state in states:
    original.load_state_dict(state);original.eval();h=features(original,Xt);hq=features(original,Xq)
    gl=head_gradients(original,h,yt,'loss');gq=head_gradients(original,hq,yq,'margin')[0]
    trace-=.03*(gl@gq).cpu().numpy();self_score+=.03*(gl*gl).sum(1).cpu().numpy()
original.load_state_dict(states[-1]);original.eval()

projections=[];qweights=[]
for k in range(2):
    subset=rng.choice(160,size=80,replace=False);model,_=train(subset,200+k)
    h=features(model,Xt);hq=features(model,Xq)
    train_g=head_gradients(model,h,yt,'margin');query_g=head_gradients(model,hq,yq,'margin')[0]
    P=torch.randn((train_g.shape[1],32),generator=torch.Generator(device='cpu').manual_seed(300+k)).to(device)/np.sqrt(32)
    phi=train_g@P;query=query_g@P
    gram=phi.T@phi+1e-3*torch.eye(32,device=device)
    projections.append((phi@torch.linalg.solve(gram,query)).cpu().numpy())
    with torch.no_grad():p_correct=model(Xt).softmax(1).gather(1,yt[:,None])[:,0]
    qweights.append((1-p_correct).cpu().numpy())
trak=np.mean(projections,axis=0)*np.mean(qweights,axis=0)

masks=[];outputs=[]
for k in range(32):
    subset=rng.choice(160,size=80,replace=False);mask=np.zeros(160);mask[subset]=1
    model,_=train(subset,1000+k)
    with torch.no_grad():logits=model(Xq)[0];margin=float((logits[yq[0]]-logits[1-yq[0]]).item())
    masks.append(mask);outputs.append(margin)
    print('LDS subset',k+1,'/ 32',flush=True)
masks=np.asarray(masks);outputs=np.asarray(outputs)
def rho(scores):
    v=spearmanr(masks@scores,outputs).statistic
    return None if not np.isfinite(v) else float(v)
top=np.argsort(-self_score)[:8]
payload={'training_size':160,'test_size':40,'poison_indices':poison.tolist(),'poison_count':8,
    'test_accuracy':test_acc,'epochs':5,'checkpoints':len(states),'projection_dimension':32,
    'ensemble_models':2,'retrained_subsets':32,'query_label':int(yq.item()),
    'tracin_lds':rho(trace),'trak_lds':rho(trak),'top_self_influence':top.tolist(),
    'poison_in_top8':int(np.isin(top,poison).sum()),'outputs':outputs.tolist(),
    'tracin_predicted':(masks@trace).tolist(),'trak_predicted':(masks@trak).tolist()}
output=Path(args.output);output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in payload.items() if k not in ('outputs','tracin_predicted','trak_predicted')},indent=2))
