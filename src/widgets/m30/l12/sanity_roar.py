"""Controles de saliencia y ROAR sobre CIFAR-10 y ResNet de la lección 30.6.

Ejecuta primero 30.6. Requiere torch, torchvision, captum, scipy, scikit-image,
scikit-learn y Pillow. Ejemplo:
python sanity_roar.py --checkpoint ood_runs/resnet18-11-oe0.pt --data ood_data --out sanity_runs --task all
Con all genera mapas, curvas, prueba de etiquetas y ROAR completo: 45.000 ejemplos
de entrenamiento, 5.000 de validación, 10.000 de test, dos semillas, fracciones
0, 0.3 y 0.6, ranking de gradiente y control aleatorio; 5 épocas por ajuste.
"""
import argparse,copy,hashlib,json,random
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torch.utils.data import Dataset,DataLoader
from torchvision import datasets,models
from captum.attr import Saliency,InputXGradient,IntegratedGradients,GuidedBackprop,LayerGradCam
from scipy.ndimage import gaussian_filter
from scipy.stats import spearmanr
from skimage.metrics import structural_similarity
from PIL import Image

p=argparse.ArgumentParser();p.add_argument('--checkpoint',required=True);p.add_argument('--data',default='ood_data')
p.add_argument('--out',default='sanity_runs');p.add_argument('--task',choices=['sanity','rankings','roar','all'],default='all');args=p.parse_args()
out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu');print('dispositivo',device,flush=True)
class Net(nn.Module):
    def __init__(self):
        super().__init__();self.body=models.resnet18(weights=None)
        self.body.conv1=nn.Conv2d(3,64,3,stride=1,padding=1,bias=False)
        self.body.maxpool=nn.Identity();self.head=nn.Linear(self.body.fc.in_features,10);self.body.fc=nn.Identity()
        for m in self.modules():
            if isinstance(m,nn.ReLU):m.inplace=False
    def forward(self,x):return self.head(self.body(x))
net=Net().to(device);net.load_state_dict(torch.load(args.checkpoint,map_location=device,weights_only=True));net.eval()
checkpoint_hash=hashlib.sha256(Path(args.checkpoint).read_bytes()).hexdigest()
train=datasets.CIFAR10(args.data,train=True,download=True);test=datasets.CIFAR10(args.data,train=False,download=True)
order=np.random.default_rng(11).permutation(len(train));train_idx=order[:45000];val_idx=order[45000:]
mean=(train.data[train_idx].mean(axis=(0,1,2))/255).astype(np.float32)
image=test.data[0];Image.fromarray(image).save(out/'cifar.png')
x=torch.from_numpy(image.transpose(2,0,1).copy()).float()[None].to(device)/255
with torch.no_grad():pred=int(net(x).argmax(1).item())

def explanation(model,x,target,method):
    if method=='grad': return Saliency(model).attribute(x,target=target,abs=False).detach()[0].abs().mean(0)
    if method=='grad_x_input':return InputXGradient(model).attribute(x,target=target).detach()[0].abs().mean(0)
    if method=='ig':return IntegratedGradients(model).attribute(x,baselines=torch.zeros_like(x),target=target,n_steps=32,internal_batch_size=8).detach()[0].abs().mean(0)
    if method=='guided':return GuidedBackprop(model).attribute(x,target=target).detach()[0].abs().mean(0)
    if method=='gradcam':
        z=LayerGradCam(model,model.body.layer4[-1]).attribute(x,target=target,relu_attributions=True)
        return F.interpolate(z,size=(32,32),mode='bilinear',align_corners=False).detach()[0,0]
    raise ValueError(method)
methods=['grad','grad_x_input','ig','gradcam','guided']
def normalize(a):
    a=np.asarray(a,dtype=float);lo,hi=float(a.min()),float(a.max())
    return np.zeros_like(a) if hi==lo else (a-lo)/(hi-lo)
def similarity(a,b):
    a,b=normalize(a),normalize(b);rho=spearmanr(a.ravel(),b.ravel()).statistic
    return {'spearman':None if not np.isfinite(rho) else float(rho),
            'ssim':float(structural_similarity(a,b,data_range=1.))}

def reset(layer):
    for m in layer.modules():
        if hasattr(m,'reset_parameters'):m.reset_parameters()
def curves(model,x,target,rank,reference):
    orig=x.detach().clone(); base=reference.detach().clone();n=32*32
    inputs_del=[];inputs_ins=[];counts=[]
    for step in range(21):
        k=(step*n)//20;idx=rank[:k]
        d=orig.clone();u=base.clone()
        d.flatten(2)[:,:,idx]=base.flatten(2)[:,:,idx]
        u.flatten(2)[:,:,idx]=orig.flatten(2)[:,:,idx]
        inputs_del.append(d);inputs_ins.append(u);counts.append(k/n)
    with torch.no_grad():
        deletion=model(torch.cat(inputs_del))[:,target].cpu().numpy()
        insertion=model(torch.cat(inputs_ins))[:,target].cpu().numpy()
    return {'fractions':counts,'deletion':deletion.tolist(),'insertion':insertion.tolist(),
            'deletion_auc':float(np.trapezoid(deletion,counts)),'insertion_auc':float(np.trapezoid(insertion,counts))}

class Masked(Dataset):
    def __init__(self,images,labels,indices,ranks,fraction):
        self.images,self.labels,self.indices,self.ranks,self.k=images,np.asarray(labels),indices,ranks,int(fraction*1024)
    def __len__(self):return len(self.indices)
    def __getitem__(self,i):
        idx=int(self.indices[i]);a=self.images[idx].astype(np.float32)/255
        if self.k:
            a=a.reshape(-1,3);a[self.ranks[i,:self.k]]=mean;a=a.reshape(32,32,3)
        return torch.from_numpy(a.transpose(2,0,1).copy()),int(self.labels[idx])
def fit_seed(dataset,seed,epochs=5,run='run'):
    random.seed(seed);np.random.seed(seed);torch.manual_seed(seed);torch.cuda.manual_seed_all(seed)
    if device.type=='cuda':torch.cuda.reset_peak_memory_stats()
    fresh=Net().to(device);optimizer=torch.optim.SGD(fresh.parameters(),lr=.1,momentum=.9,weight_decay=5e-4)
    schedule=torch.optim.lr_scheduler.CosineAnnealingLR(optimizer,epochs)
    loader=DataLoader(dataset,batch_size=128,shuffle=True,num_workers=0)
    checkpoint_dir=out/'checkpoints';checkpoint_dir.mkdir(parents=True,exist_ok=True)
    path=checkpoint_dir/(run+'.pt');start_epoch=0
    if path.exists():
        saved=torch.load(path,map_location=device,weights_only=True)
        if saved['seed']!=seed or saved['epochs']!=epochs or saved['source_sha256']!=checkpoint_hash:
            raise ValueError('El checkpoint no corresponde al protocolo actual')
        if saved.get('device')!=str(device):print('Dispositivo distinto al guardar:',saved.get('device'),'→',device,flush=True)
        fresh.load_state_dict(saved['model']);optimizer.load_state_dict(saved['optimizer']);schedule.load_state_dict(saved['scheduler'])
        torch.set_rng_state(saved['torch_rng'].cpu())
        if device.type=='cuda' and saved['cuda_rng'] is not None:
            torch.cuda.set_rng_state_all([s.cpu() for s in saved['cuda_rng']])
        start_epoch=saved['epoch'];print('Reanudando',run,'desde época',start_epoch,flush=True)
    for epoch in range(start_epoch,epochs):
        fresh.train();losses=[]
        for bx,by in loader:
            bx,by=bx.to(device),by.to(device);optimizer.zero_grad(set_to_none=True)
            loss=F.cross_entropy(fresh(bx),by);loss.backward();optimizer.step();losses.append(loss.item())
        schedule.step()
        temp=path.with_suffix('.pt.part')
        torch.save({'model':fresh.state_dict(),'optimizer':optimizer.state_dict(),'scheduler':schedule.state_dict(),
            'epoch':epoch+1,'epochs':epochs,'seed':seed,'source_sha256':checkpoint_hash,'device':str(device),
            'torch_rng':torch.get_rng_state(),'cuda_rng':torch.cuda.get_rng_state_all() if device.type=='cuda' else None},temp)
        temp.replace(path)
        print('seed',seed,'época',epoch+1,'pérdida',float(np.mean(losses)),'checkpoint',path,
              'pico CUDA bytes',torch.cuda.max_memory_allocated() if device.type=='cuda' else 0,flush=True)
    fresh.eval();return fresh
def accuracy(model,dataset):
    loader=DataLoader(dataset,batch_size=256,num_workers=0);correct=0;total=0
    with torch.no_grad():
        for bx,by in loader:
            correct+=int((model(bx.to(device)).argmax(1).cpu()==by).sum());total+=len(by)
    return correct/total

if args.task in ('sanity','all'):
    original={m:normalize(explanation(net,x,pred,m).cpu().numpy()) for m in methods}
    maps=[{'stage':'original','maps':{k:v.ravel().tolist() for k,v in original.items()},
           'metrics':{k:similarity(v,v) for k,v in original.items()}}]
    randomized=copy.deepcopy(net);torch.manual_seed(111)
    for name,layer in [('cabeza',randomized.head),('layer4',randomized.body.layer4),('layer3',randomized.body.layer3),
                       ('layer2',randomized.body.layer2),('layer1',randomized.body.layer1),('entrada',randomized.body.conv1)]:
        reset(layer);maps_now={m:normalize(explanation(randomized,x,pred,m).cpu().numpy()) for m in methods}
        maps.append({'stage':name,'maps':{k:v.ravel().tolist() for k,v in maps_now.items()},
                     'metrics':{k:similarity(original[k],v) for k,v in maps_now.items()}})
        print('aleatorizada',name,flush=True)
    originals={m:explanation(net,x,pred,m).cpu().numpy() for m in methods}
    originals['aleatorio']=np.random.default_rng(31).random((32,32))
    refs={'cero':torch.zeros_like(x),
          'media':torch.as_tensor(mean,device=device)[None,:,None,None].expand_as(x).clone(),
          'difuminada':torch.from_numpy(gaussian_filter(image.astype(np.float32)/255,sigma=(2,2,0)).transpose(2,0,1).copy())[None].to(device)}
    results={}
    for method,attribution in originals.items():
        ranking=np.argsort(-np.abs(attribution).ravel(),kind='stable')
        results[method]={key:curves(net,x,pred,ranking,base) for key,base in refs.items()}
    report={'checkpoint_sha256':checkpoint_hash,'device':str(device),'index':0,'true_label':int(test.targets[0]),'target':pred,
            'classes':test.classes,'methods':methods,'maps':maps,'curves':results}
    (out/'sanity.json').write_text(json.dumps(report,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print('sanity y curvas guardados',flush=True)

if args.task in ('rankings','roar','all'):
    def rankings(ds,indices):
        result=[]
        for start in range(0,len(indices),128):
            idx=indices[start:start+128]
            batch=torch.from_numpy(ds.data[idx].transpose(0,3,1,2).copy()).float().to(device)/255
            batch.requires_grad_(True);logits=net(batch);target=logits.argmax(1)
            selected=logits.gather(1,target[:,None]).sum();grad=torch.autograd.grad(selected,batch)[0]
            sal=grad.detach().abs().mean(1).flatten(1).cpu().numpy()
            result.append(np.argsort(-sal,axis=1,kind='stable'))
        return np.concatenate(result)
    test_idx=np.arange(len(test));ranking_path=out/'rankings.npz';metadata=out/'rankings-meta.json'
    if ranking_path.exists() and metadata.exists():
        meta=json.loads(metadata.read_text(encoding='utf-8'))
        if meta['checkpoint_sha256']!=checkpoint_hash:raise ValueError('Rankings de otro checkpoint')
        arrays=np.load(ranking_path);train_rank=arrays['train'];val_rank=arrays['validation'];test_rank=arrays['test']
        rand_train=arrays['random_train'];rand_val=arrays['random_validation'];rand_test=arrays['random_test']
        print('Rankings cargados de',ranking_path,flush=True)
    else:
        if device.type=='cuda':torch.cuda.reset_peak_memory_stats()
        train_rank=rankings(train,train_idx).astype(np.int16);print('Ranking entrenamiento listo',flush=True)
        val_rank=rankings(train,val_idx).astype(np.int16);print('Ranking validación listo',flush=True)
        test_rank=rankings(test,test_idx).astype(np.int16);print('Ranking test listo',flush=True)
        random_orders=np.random.default_rng(93)
        rand_train=np.argsort(random_orders.random(train_rank.shape),axis=1).astype(np.int16)
        rand_val=np.argsort(random_orders.random(val_rank.shape),axis=1).astype(np.int16)
        rand_test=np.argsort(random_orders.random(test_rank.shape),axis=1).astype(np.int16)
        np.savez(ranking_path,train=train_rank,validation=val_rank,test=test_rank,
                 random_train=rand_train,random_validation=rand_val,random_test=rand_test)
        meta={'checkpoint_sha256':checkpoint_hash,'device':str(device),'peak_cuda_bytes':torch.cuda.max_memory_allocated() if device.type=='cuda' else 0}
        metadata.write_text(json.dumps(meta,indent=2),encoding='utf-8');print('Rankings guardados',json.dumps(meta),flush=True)

if args.task in ('roar','all'):
    progress=out/'roar.json'
    if progress.exists():
        previous=json.loads(progress.read_text(encoding='utf-8'))
        if previous['checkpoint_sha256']!=checkpoint_hash or previous['epochs']!=5:
            raise ValueError('Resultados previos de otro protocolo')
        items=previous['results']
    else:items=[]
    for seed in (11,23):
        for fraction in (0.,.3,.6):
            for method in (['grad','aleatorio'] if fraction else ['sin_borrado']):
                if any(item['seed']==seed and item['fraction']==fraction and item['method']==method for item in items):
                    print('Condición ya completada',seed,fraction,method,flush=True);continue
                tr=train_rank if method!='aleatorio' else rand_train;va=val_rank if method!='aleatorio' else rand_val;te=test_rank if method!='aleatorio' else rand_test
                dataset=Masked(train.data,train.targets,train_idx,tr,fraction)
                print('ROAR',seed,fraction,method,flush=True)
                fitted=fit_seed(dataset,seed,run=f'roar-{seed}-{fraction}-{method}')
                valid=Masked(train.data,train.targets,val_idx,va,fraction)
                tr_test=Masked(test.data,test.targets,test_idx,te,fraction)
                val_acc=accuracy(fitted,valid);acc=accuracy(fitted,tr_test)
                items.append({'seed':seed,'fraction':fraction,'method':method,'validation_accuracy':val_acc,'test_accuracy':acc})
                (out/'roar.json').write_text(json.dumps({'checkpoint_sha256':checkpoint_hash,'epochs':5,'results':items},indent=2),encoding='utf-8')
                print('exactitud de test',acc,flush=True)
    # Etiquetas aleatorizadas: modelo desde cero, mismas entradas naturales.
    if not (out/'label-randomization.json').exists():
        shuffled=np.asarray(train.targets).copy();shuffled[train_idx]=np.random.default_rng(71).permutation(shuffled[train_idx])
        shuffled_ds=Masked(train.data,shuffled,train_idx,train_rank,0.)
        print('Entrenando control de etiquetas permutadas',flush=True)
        label_model=fit_seed(shuffled_ds,71,run='label-randomization')
        label_maps={m:normalize(explanation(label_model,x,pred,m).cpu().numpy()) for m in methods}
        ref={m:normalize(explanation(net,x,pred,m).cpu().numpy()) for m in methods}
        result={m:similarity(ref[m],label_maps[m]) for m in methods}
        (out/'label-randomization.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
        print('control de etiquetas guardado',flush=True)
    # Comparación emparejada: misma semilla y receta, solo cambian etiquetas.
    if not (out/'label-matched.json').exists():
        shuffled=np.asarray(train.targets).copy();shuffled[train_idx]=np.random.default_rng(71).permutation(shuffled[train_idx])
        shuffled_ds=Masked(train.data,shuffled,train_idx,train_rank,0.)
        clean_ds=Masked(train.data,train.targets,train_idx,train_rank,0.)
        label_model=fit_seed(shuffled_ds,71,run='label-randomization')
        clean_model=fit_seed(clean_ds,71,run='label-clean-matched')
        shuffled_maps={m:normalize(explanation(label_model,x,pred,m).cpu().numpy()) for m in methods}
        clean_maps={m:normalize(explanation(clean_model,x,pred,m).cpu().numpy()) for m in methods}
        matched={'seed':71,'epochs':5,'device':str(device),
            'shuffled_fit_accuracy':accuracy(label_model,shuffled_ds),
            'clean_fit_accuracy':accuracy(clean_model,clean_ds),
            'maps':{m:similarity(clean_maps[m],shuffled_maps[m]) for m in methods}}
        (out/'label-matched.json').write_text(json.dumps(matched,indent=2),encoding='utf-8')
        print('control emparejado guardado',json.dumps(matched),flush=True)
