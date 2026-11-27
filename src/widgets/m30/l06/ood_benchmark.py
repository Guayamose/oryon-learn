"""CIFAR-10 ResNet-18, ODIN y exposición auxiliar. Ejecutar en CUDA.

Instala PyTorch, torchvision, numpy, scipy y scikit-learn compatibles. Por defecto
descarga datasets públicos a ./ood_data y escribe resultados en ./ood_runs.
El protocolo fija hiperparámetros antes de evaluar los conjuntos OOD de test.
"""
import itertools, json, os, random, time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader, Subset
from torchvision import datasets, transforms, models
from sklearn.metrics import roc_auc_score, average_precision_score, roc_curve

ROOT=Path(os.environ.get('OOD_DATA','ood_data'))
OUT=Path(os.environ.get('OOD_OUT','ood_runs'));OUT.mkdir(parents=True,exist_ok=True)
EPOCHS=int(os.environ.get('OOD_EPOCHS','15'))
if not torch.cuda.is_available(): raise RuntimeError('Se necesita CUDA para este banco de pruebas.')
device='cuda';torch.backends.cudnn.benchmark=True
augment=transforms.Compose([transforms.RandomCrop(32,padding=4),transforms.RandomHorizontalFlip(),transforms.ToTensor()])
plain=transforms.Compose([transforms.Resize((32,32)),transforms.ToTensor()])
aux_aug=transforms.Compose([transforms.Resize((32,32)),transforms.RandomHorizontalFlip(),transforms.ToTensor()])

class Net(nn.Module):
 def __init__(self):
  super().__init__();self.body=models.resnet18(weights=None)
  self.body.conv1=nn.Conv2d(3,64,3,stride=1,padding=1,bias=False)
  self.body.maxpool=nn.Identity();self.head=nn.Linear(self.body.fc.in_features,10);self.body.fc=nn.Identity()
 def forward(self,x):
  h=self.body(x);return self.head(h),h

def loader(ds,batch=128,shuffle=False):
 return DataLoader(ds,batch_size=batch,shuffle=shuffle,num_workers=0,pin_memory=True)
def metrics(id_score,ood_score):
 labels=np.r_[np.ones(len(id_score)),np.zeros(len(ood_score))]
 s=np.r_[id_score,ood_score];fpr,tpr,_=roc_curve(labels,s,drop_intermediate=False)
 j=int(np.searchsorted(tpr,.95,side='left'))
 if j==0 or tpr[j]==.95: f95=fpr[j]
 else: f95=fpr[j-1]+(.95-tpr[j-1])/(tpr[j]-tpr[j-1])*(fpr[j]-fpr[j-1])
 return {'auroc':float(roc_auc_score(labels,s)),'aupr_id':float(average_precision_score(labels,s)),'fpr95_interpolada':float(f95)}

def collect(net,ld,odin=False):
 net.eval();hs=[];zs=[];ys=[];od=[]
 for x,y in ld:
  x=x.to(device,non_blocking=True)
  with torch.no_grad(): z,h=net(x)
  hs.append(h.cpu());zs.append(z.cpu());ys.append(y)
  if odin:
   # Fixed a priori: T=1000 and epsilon=.001 in the [0,1] pixel scale.
   x=x.detach().requires_grad_(True); logits,_=net(x)
   pseudo=logits.argmax(1);loss=nn.functional.cross_entropy(logits/1000,pseudo)
   grad=torch.autograd.grad(loss,x)[0]
   perturbed=(x-.001*grad.sign()).clamp(0,1).detach()
   with torch.no_grad(): zz,_=net(perturbed);od.append((zz/1000).softmax(1).max(1).values.cpu())
 return torch.cat(hs),torch.cat(zs),torch.cat(ys),torch.cat(od) if od else None

def prepare_stats(h,y):
 unit=nn.functional.normalize(h,dim=1);means=torch.stack([unit[y==k].mean(0) for k in range(10)])
 r=unit-means[y];cov=r.T@r/len(r)+.002*torch.eye(h.shape[1])
 precision=torch.linalg.inv(cov).to(device);means=means.to(device)
 bank=unit[:5000].to(device); cutoff=torch.quantile(h.flatten(),.9).item()
 return means,precision,bank,cutoff

def score(h,z,stats,net,odin):
 means,precision,bank,cutoff=stats
 msp=z.softmax(1).max(1).values;maxlog=z.max(1).values;energy=z.logsumexp(1)
 u=nn.functional.normalize(h,dim=1);mahal=[];knn=[];react=[]
 for chunk in u.split(256):
  diff=chunk.to(device)[:,None,:]-means[None,:,:]
  mahal.append(-torch.einsum('nki,ij,nkj->nk',diff,precision,diff).min(1).values.cpu())
  knn.append(-torch.cdist(chunk.to(device),bank).topk(5,largest=False).values[:,-1].cpu())
 with torch.no_grad():
  for chunk in h.split(256): react.append(net.head(chunk.to(device).clamp(max=cutoff)).logsumexp(1).cpu())
 return {'MSP':msp.numpy(),'max_logit':maxlog.numpy(),'menos_energia':energy.numpy(),
         'Mahalanobis':torch.cat(mahal).numpy(),'kNN':torch.cat(knn).numpy(),
         'ReAct':torch.cat(react).numpy(),'ODIN':odin.numpy()}

cifar_train=datasets.CIFAR10(str(ROOT),train=True,download=True,transform=augment)
cifar_eval=datasets.CIFAR10(str(ROOT),train=True,download=True,transform=plain)
cifar_test=datasets.CIFAR10(str(ROOT),train=False,download=True,transform=plain)
cifar100=datasets.CIFAR100(str(ROOT),train=False,download=True,transform=plain)
svhn=datasets.SVHN(str(ROOT),split='test',download=True,transform=plain)
dtd_train=datasets.DTD(str(ROOT),split='train',download=True,transform=aux_aug)
dtd_test=datasets.DTD(str(ROOT),split='test',download=True,transform=plain)
result_path=OUT/'results.json'
report=json.loads(result_path.read_text(encoding='utf-8')) if result_path.exists() else []
if any(r.get('epochs')!=EPOCHS for r in report):
 raise ValueError('La carpeta contiene resultados de otro número de épocas; usa otra carpeta OOD_OUT.')
completed={(r['seed'],r['oe']) for r in report}
for seed in [11,23,47]:
 random.seed(seed);np.random.seed(seed);torch.manual_seed(seed);torch.cuda.manual_seed_all(seed)
 order=np.random.default_rng(seed).permutation(len(cifar_train));train_idx=order[:45000]
 train=loader(Subset(cifar_train,train_idx),shuffle=True); bank_loader=loader(Subset(cifar_eval,train_idx[:5000]))
 aux=loader(dtd_train,shuffle=True)
 for exposed in [False,True]:
  if (seed,exposed) in completed:
   print('ya completado',seed,'OE',exposed,flush=True);continue
  torch.manual_seed(seed);torch.cuda.manual_seed_all(seed)
  net=Net().to(device);checkpoint=OUT/f'resnet18-{seed}-oe{int(exposed)}.pt';meta=checkpoint.with_suffix('.json')
  contract={'seed':seed,'oe':exposed,'epochs':EPOCHS}
  reusable=checkpoint.exists() and meta.exists() and json.loads(meta.read_text(encoding='utf-8'))==contract
  if checkpoint.exists() and not reusable:
   raise ValueError(f'Checkpoint sin metadatos compatibles: {checkpoint}. Usa otra carpeta OOD_OUT.')
  if reusable:
   net.load_state_dict(torch.load(checkpoint,map_location=device,weights_only=True));print('checkpoint existente',checkpoint,flush=True)
  else:
   opt=torch.optim.SGD(net.parameters(),lr=.1,momentum=.9,weight_decay=5e-4)
   scheduler=torch.optim.lr_scheduler.CosineAnnealingLR(opt,EPOCHS)
   progress=OUT/f'resnet18-{seed}-oe{int(exposed)}-progreso.pt';first_epoch=0
   if progress.exists():
    state=torch.load(progress,map_location='cpu',weights_only=True)
    if state['contract']!=contract:raise ValueError(f'Progreso incompatible: {progress}')
    net.load_state_dict(state['model']);opt.load_state_dict(state['optimizer']);scheduler.load_state_dict(state['scheduler'])
    random.setstate(state['python_rng']);nstate=state['numpy_rng'];np.random.set_state((nstate[0],np.asarray(nstate[1],dtype=np.uint32),nstate[2],nstate[3],nstate[4]))
    torch.set_rng_state(state['torch_rng']);torch.cuda.set_rng_state_all(state['cuda_rng']);first_epoch=state['epoch']
    print('reanudado',seed,'OE',exposed,'época completada',first_epoch,flush=True)
   for epoch in range(first_epoch,EPOCHS):
    net.train();it=iter(aux);losses=[];started=time.perf_counter()
    if epoch==first_epoch:torch.cuda.reset_peak_memory_stats()
    for x,y in train:
     x=x.to(device,non_blocking=True);y=y.to(device,non_blocking=True)
     opt.zero_grad(set_to_none=True);z,_=net(x);loss=nn.functional.cross_entropy(z,y);loss.backward()
     if exposed:
      try: ox,_=next(it)
      except StopIteration: it=iter(aux);ox,_=next(it)
      oz,_=net(ox.to(device,non_blocking=True));aux_loss=.5*(-nn.functional.log_softmax(oz,dim=1).mean());aux_loss.backward();logged_loss=loss.item()+aux_loss.item()
     else:logged_loss=loss.item()
     opt.step();losses.append(logged_loss)
     if epoch==first_epoch and len(losses)==1:
      print('primer minibatch: pico asignado MiB',round(torch.cuda.max_memory_allocated()/2**20,1),'reservado MiB',round(torch.cuda.max_memory_reserved()/2**20,1),flush=True)
    scheduler.step()
    nstate=np.random.get_state();state={'contract':contract,'epoch':epoch+1,'model':net.state_dict(),'optimizer':opt.state_dict(),'scheduler':scheduler.state_dict(),
      'python_rng':random.getstate(),'numpy_rng':(nstate[0],nstate[1].tolist(),nstate[2],nstate[3],nstate[4]),'torch_rng':torch.get_rng_state(),'cuda_rng':torch.cuda.get_rng_state_all()}
    tmp=progress.with_suffix('.tmp');torch.save(state,tmp);os.replace(tmp,progress)
    print('seed',seed,'OE',exposed,'época',epoch+1,'loss',np.mean(losses),'segundos',round(time.perf_counter()-started,2),flush=True)
   torch.save(net.state_dict(),checkpoint);meta.write_text(json.dumps(contract),encoding='utf-8');progress.unlink(missing_ok=True)
  h,z,y,_=collect(net,bank_loader);stats=prepare_stats(h,y)
  h,z,y,o=collect(net,loader(cifar_test),True);id_scores=score(h,z,stats,net,o)
  accuracy=float((z.argmax(1)==y).float().mean());item={'seed':seed,'oe':exposed,'epochs':EPOCHS,'id_accuracy':accuracy,'datasets':{}}
  for name,ds in [('CIFAR100',cifar100),('SVHN',svhn),('DTD',dtd_test)]:
   h,z,y,o=collect(net,loader(ds),True);other=score(h,z,stats,net,o)
   item['datasets'][name]={key:metrics(id_scores[key],other[key]) for key in id_scores}
   print('seed',seed,'OE',exposed,name,item['datasets'][name],flush=True)
  report.append(item);tmp=result_path.with_suffix('.tmp');tmp.write_text(json.dumps(report,indent=2),encoding='utf-8');os.replace(tmp,result_path)
  # Permite un relevo acordado solo después de guardar la evaluación completa.
  if (OUT/'pausar-tras-configuracion').exists():
   print('pausa solicitada tras guardar configuración',seed,'OE',exposed,flush=True);raise SystemExit(0)
 else:
  continue
 break

for exposed in [False,True]:
 for dataset in ['CIFAR100','SVHN','DTD']:
  for method in ['MSP','max_logit','menos_energia','Mahalanobis','kNN','ReAct','ODIN']:
   values=[r['datasets'][dataset][method]['fpr95_interpolada'] for r in report if r['oe']==exposed]
   print('OE',exposed,dataset,method,'FPR95 media y desviación',np.mean(values),np.std(values,ddof=1))
