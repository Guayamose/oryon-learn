"""Nueve autoencoders pequeños en CIFAR-10 y medición LPIPS real.

Uso: python measure_autoencoders.py <directorio parquet CIFAR>
Requiere PyTorch, torchvision, pyarrow, pillow y lpips==0.1.4. Guarda solo
imágenes y métricas pequeñas; no copia ni publica pesos de la red LPIPS.
"""
import hashlib
import io
import json
import math
import os
import sys
from pathlib import Path
os.environ.setdefault('CUBLAS_WORKSPACE_CONFIG', ':4096:8')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
os.environ.setdefault('OMP_NUM_THREADS', '1')
import numpy as np
import pyarrow.parquet as pq
import torch
import torch.nn.functional as F
from torch import nn
from PIL import Image
import lpips

torch.set_num_threads(1)
torch.backends.cudnn.benchmark=False
torch.backends.cudnn.deterministic=True
torch.manual_seed(2210)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
folder=Path(sys.argv[1]); out=Path('src/widgets/m19/l22/compression-images');out.mkdir(parents=True,exist_ok=True)
def sha(path):
    h=hashlib.sha256()
    with open(path,'rb') as file:
        for b in iter(lambda:file.read(1024*1024),b''):h.update(b)
    return h.hexdigest()
def load(split,n):
    paths=sorted(folder.glob(f'{split}-*.parquet'));assert paths
    rows=[]
    for batch in pq.ParquetFile(paths[0]).iter_batches(batch_size=128,columns=['img','label']):
        for row in batch.to_pylist():
            with Image.open(io.BytesIO(row['img']['bytes'])) as im:arr=np.asarray(im.convert('RGB'),dtype=np.uint8).copy()
            rows.append((arr,int(row['label'])))
            if len(rows)==n:break
        if len(rows)==n:break
    assert len(rows)==n
    return torch.tensor(np.stack([r[0] for r in rows])).permute(0,3,1,2).float().div(127.5).sub(1),[r[1] for r in rows],paths[0]
train,_,train_path=load('train',512);test,labels,test_path=load('test',8);train=train.to(device);test=test.to(device)

class Autoencoder(nn.Module):
    def __init__(self,f,c):
        super().__init__();levels=int(math.log2(f));enc=[];inputs=3
        for _ in range(levels):enc.extend([nn.Conv2d(inputs,32,4,stride=2,padding=1),nn.SiLU()]);inputs=32
        enc.append(nn.Conv2d(32,c,1));self.encoder=nn.Sequential(*enc)
        dec=[nn.Conv2d(c,32,1),nn.SiLU()]
        for i in range(levels):
            last=i==levels-1;dec.append(nn.ConvTranspose2d(32,3 if last else 32,4,stride=2,padding=1));dec.append(nn.Tanh() if last else nn.SiLU())
        self.decoder=nn.Sequential(*dec)
    def forward(self,x):z=self.encoder(x);return self.decoder(z),z

def save_rgb(t,path):
    image=((t.detach().float().cpu().clamp(-1,1)+1)*127.5).round().byte().permute(1,2,0).numpy();Image.fromarray(image,'RGB').save(path)
def save_latent(z,path):
    z=z.detach().float().cpu().numpy();lo=float(z.min());hi=float(z.max());scaled=np.zeros_like(z) if hi<=lo else (z-lo)/(hi-lo)
    arr=np.uint8(np.round(scaled*255));Image.fromarray(arr,'L').save(path)

# LPIPS Alex con pesos oficiales de ImageNet y calibración lpips 0.1.4.
metric=lpips.LPIPS(net='alex',verbose=False).to(device).eval()
indices=torch.randint(0,len(train),(180,32),generator=torch.Generator().manual_seed(2211))
results=[]
for f in (4,8,16):
 for c in (4,8,16):
    torch.manual_seed(2210+100*f+c);model=Autoencoder(f,c).to(device);opt=torch.optim.Adam(model.parameters(),lr=.001)
    model.train()
    for batch in indices:
        pred,_=model(train[batch.to(device)]);loss=F.mse_loss(pred,train[batch.to(device)]);opt.zero_grad(set_to_none=True);loss.backward();opt.step()
    model.eval()
    with torch.no_grad():
        pred,z=model(test);mse=(pred-test).square().mean(dim=(1,2,3));psnr=(10*torch.log10(4/mse));distance=metric(pred,test).reshape(-1)
    assert torch.isfinite(pred).all() and torch.isfinite(distance).all()
    for sample in range(3):
        save_rgb(pred[sample],out/f'f{f}-c{c}-s{sample}.png')
        for channel in range(c):save_latent(z[sample,channel],out/f'f{f}-c{c}-s{sample}-z{channel}.png')
        atlas=Image.new('L',(128,32*math.ceil(c/4)))
        for channel in range(c):
            with Image.open(out/f'f{f}-c{c}-s{sample}-z{channel}.png') as tile:
                atlas.paste(tile.resize((32,32),Image.Resampling.NEAREST),((channel%4)*32,(channel//4)*32))
        atlas.save(out/f'f{f}-c{c}-s{sample}-atlas.png')
    results.append({'f':f,'channels':c,'parameters':sum(p.numel() for p in model.parameters()),'shape':list(z.shape[1:]),'train_final_mse':float(loss.detach().cpu()),'psnr':psnr.cpu().tolist(),'lpips':distance.cpu().tolist(),'seed':2210+100*f+c})
    print('f',f,'c',c,'PSNR medio',float(psnr.mean()),'LPIPS medio',float(distance.mean()),flush=True)
    del model,opt,pred,z,mse,psnr,distance,loss;torch.cuda.empty_cache()
for i in range(3):save_rgb(test[i],out/f'original-s{i}.png')
weights_path=Path(torch.hub.get_dir())/'checkpoints'/'alexnet-owt-7be5be79.pth'
meta={'description':'Nueve autoencoders convolucionales deterministas entrenados brevemente con MSE; no son modelos perceptuales convergidos.',
      'dataset':'CIFAR-10, primeras 512 filas train y primeras 8 test del parquet oficial','train_file':train_path.name,'train_sha256':sha(train_path),'test_file':test_path.name,'test_sha256':sha(test_path),'test_labels':labels,
      'train_count':512,'test_count':8,'display_count':3,'updates':180,'batch_size':32,'optimizer':'Adam, lr=0.001','batch_seed':2211,'initialization':'semilla 2210+100f+c',
      'metric':'LPIPS 0.1.4, backbone AlexNet ImageNet y calibración v0.1; entrada RGB en [-1,1]','alexnet_file':weights_path.name,'alexnet_sha256':sha(weights_path),
      'psnr':'10 log10(4/MSE), MSE por imagen RGB en [-1,1]','latent_display':'Cada canal de cada imagen se normaliza de su mínimo a su máximo solo para dibujar.','results':results}
Path('src/widgets/m19/l22/compression-data.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf-8')
print('Datos y 9 reconstrucciones guardados; GPU liberada.',flush=True)
del metric,train,test;torch.cuda.empty_cache()
