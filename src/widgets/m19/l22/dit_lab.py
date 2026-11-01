"""Entrenamiento DiT sobre latentes precomputados, CIFAR y VAE SD."""
import copy, hashlib, io, json, math, os
from pathlib import Path
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import torch
import torch.nn.functional as F
import torch.utils.checkpoint
from torch import nn
from torch.utils.data import Dataset, DataLoader, Subset, TensorDataset
from torchvision import datasets, transforms
from torchvision.utils import save_image
from PIL import Image
from diffusers import AutoencoderKL
from huggingface_hub import snapshot_download
from cleanfid.inception_torchscript import InceptionV3W
from cleanfid.resize import build_resizer
torch.set_num_threads(2)


def timestep_embedding(t, dim=256):
    half=dim//2
    frequency=torch.exp(-math.log(10000)*torch.arange(half,device=t.device,dtype=torch.float32)/half)
    phase=t.float()[:,None]*frequency[None]
    return torch.cat([phase.cos(),phase.sin()],dim=1)


def position_embedding(side,dim):
    if dim%4: raise ValueError('La dimensión debe ser múltiplo de cuatro')
    y,x=torch.meshgrid(torch.arange(side),torch.arange(side),indexing='ij')
    freq=torch.exp(-math.log(10000)*torch.arange(dim//4,dtype=torch.float32)/(dim//4))
    px=x.reshape(-1,1)*freq[None];py=y.reshape(-1,1)*freq[None]
    return torch.cat([px.sin(),px.cos(),py.sin(),py.cos()],dim=1)[None]


def modulate(x,shift,scale):
    return x*(1+scale[:,None,:])+shift[:,None,:]


class Attention(nn.Module):
    def __init__(self,width,heads):
        super().__init__()
        if width%heads:raise ValueError('Dimensión incompatible con cabezas')
        self.heads=heads
        self.qkv=nn.Linear(width,3*width,bias=True)
        self.proj=nn.Linear(width,width)
    def forward(self,x):
        B,N,D=x.shape; d=D//self.heads
        q,k,v=self.qkv(x).reshape(B,N,3,self.heads,d).permute(2,0,3,1,4).unbind(0)
        y=F.scaled_dot_product_attention(q,k,v).transpose(1,2).reshape(B,N,D)
        return self.proj(y)


class DiTBlock(nn.Module):
    def __init__(self,width,heads):
        super().__init__()
        self.norm1=nn.LayerNorm(width,elementwise_affine=False,eps=1e-6)
        self.norm2=nn.LayerNorm(width,elementwise_affine=False,eps=1e-6)
        self.attn=Attention(width,heads)
        self.mlp=nn.Sequential(nn.Linear(width,4*width),nn.GELU(approximate='tanh'),nn.Linear(4*width,width))
        self.mod=nn.Sequential(nn.SiLU(),nn.Linear(width,6*width))
        nn.init.zeros_(self.mod[-1].weight);nn.init.zeros_(self.mod[-1].bias)
    def forward(self,x,c):
        sh1,sc1,gate1,sh2,sc2,gate2=self.mod(c).chunk(6,dim=1)
        x=x+gate1[:,None,:]*self.attn(modulate(self.norm1(x),sh1,sc1))
        return x+gate2[:,None,:]*self.mlp(modulate(self.norm2(x),sh2,sc2))


class DiT(nn.Module):
    def __init__(self,side=16,width=384,depth=12,heads=6,classes=10,patch=2,checkpoint_blocks=True):
        super().__init__()
        if side%patch: raise ValueError('El latente debe dividirse en parches enteros')
        self.width,self.side,self.patch,self.checkpoint_blocks=width,side,patch,checkpoint_blocks
        self.patchify=nn.Conv2d(4,width,kernel_size=patch,stride=patch)
        self.register_buffer('pos',position_embedding(side//patch,width),persistent=True)
        self.time=nn.Sequential(nn.Linear(256,width),nn.SiLU(),nn.Linear(width,width))
        self.label=nn.Embedding(classes+1,width)
        self.blocks=nn.ModuleList([DiTBlock(width,heads) for _ in range(depth)])
        self.norm=nn.LayerNorm(width,elementwise_affine=False,eps=1e-6)
        self.final_mod=nn.Sequential(nn.SiLU(),nn.Linear(width,2*width))
        self.final=nn.Linear(width,patch*patch*4)
        nn.init.zeros_(self.final_mod[-1].weight);nn.init.zeros_(self.final_mod[-1].bias)
        nn.init.zeros_(self.final.weight);nn.init.zeros_(self.final.bias)
    def forward(self,z,t,labels):
        x=self.patchify(z).flatten(2).transpose(1,2)+self.pos
        c=self.time(timestep_embedding(t))+self.label(labels)
        for block in self.blocks:
            if self.training and self.checkpoint_blocks:
                x=torch.utils.checkpoint.checkpoint(block,x,c,use_reentrant=False)
            else:x=block(x,c)
        shift,scale=self.final_mod(c).chunk(2,dim=1)
        x=self.final(modulate(self.norm(x),shift,scale))
        B=x.shape[0];n=self.side//self.patch;p=self.patch
        return x.reshape(B,n,n,p,p,4).permute(0,5,1,3,2,4).reshape(B,4,self.side,self.side)


class CifarParquet(Dataset):
    def __init__(self,folder,split,count):
        import pyarrow.parquet as pq
        self.rows=[];self.used=[]
        for path in sorted(Path(folder).glob(f'{split}-*.parquet')):
            self.used.append(str(path))
            for batch in pq.ParquetFile(path).iter_batches(batch_size=128,columns=['img','label']):
                for row in batch.to_pylist():
                    self.rows.append((row['img']['bytes'],int(row['label'])))
                    if len(self.rows)>=count:break
                if len(self.rows)>=count:break
            if len(self.rows)>=count:break
        if len(self.rows)<count:raise ValueError('No hay suficientes imágenes en parquet')
    def __len__(self):return len(self.rows)
    def __getitem__(self,index):
        image,label=self.rows[index]
        with Image.open(io.BytesIO(image)) as img:
            return transforms.ToTensor()(img.convert('RGB')),label


def get_cifar(root,quick,parquet,n_train,n_test):
    if parquet:
        if not quick:raise ValueError('El parquet es solo para verificación corta')
        train=CifarParquet(parquet,'train',n_train);test=CifarParquet(parquet,'test',n_test)
        return train,test,{'source':'parquet CIFAR-10','train':'primeras filas','test':'primeras filas',
                           'files':[{'name':Path(p).name,'sha256':sha256(p)} for p in train.used+test.used]}
    train=datasets.CIFAR10(root,train=True,download=True,transform=transforms.ToTensor())
    test=datasets.CIFAR10(root,train=False,download=True,transform=transforms.ToTensor())
    ids=torch.randperm(len(train),generator=torch.Generator().manual_seed(2210))[:n_train].tolist()
    return Subset(train,ids),Subset(test,range(n_test)),{'source':'torchvision CIFAR-10',
           'train':'permutación con semilla 2210','test':'primeras filas'}


def sha256(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()


@torch.no_grad()
def encode_data(vae,data,batch_size,device,scale,keep_images=True):
    latents=[];labels=[];real=[];recon=[]
    for images,y in DataLoader(data,batch_size=batch_size,shuffle=False,num_workers=0):
        images=F.interpolate(images.to(device),size=(128,128),mode='bicubic',align_corners=False).clamp(0,1)
        z=vae.encode(images*2-1).latent_dist.mode()*scale
        latents.append(z.cpu().float());labels.append(y)
        if keep_images:
            r=vae.decode(z/scale).sample
            real.append(images.cpu());recon.append(((r+1)/2).cpu())
    return torch.cat(latents),torch.cat(labels),torch.cat(real) if keep_images else None,torch.cat(recon) if keep_images else None


def image_features(images,inception,device):
    resize=build_resizer('clean');out=[]
    with torch.inference_mode():
        for i in range(0,len(images),4):
            pixels=(images[i:i+4].clamp(0,1)*255).round().to(torch.uint8)
            arrays=pixels.permute(0,2,3,1).cpu().numpy()
            resized=np.stack([resize(a).transpose(2,0,1) for a in arrays])
            out.append(inception(torch.from_numpy(resized).to(device)).cpu().numpy())
    return np.concatenate(out)


def fid(real,fake):
    a,b=np.asarray(real,np.float64),np.asarray(fake,np.float64)
    x,y=a-a.mean(0),b-b.mean(0)
    cross=np.linalg.svd(x@y.T,compute_uv=False).sum()/math.sqrt((len(x)-1)*(len(y)-1))
    value=np.square(a.mean(0)-b.mean(0)).sum()+(x*x).sum()/(len(x)-1)+(y*y).sum()/(len(y)-1)-2*cross
    if value < -1e-7:raise ValueError('FID negativo fuera de tolerancia')
    return max(float(value),0.)


def verify(device):
    torch.manual_seed(2201)
    block=DiTBlock(32,4).to(device)
    x=torch.randn(2,5,32,device=device);c=torch.randn(2,32,device=device)
    result=block(x,c)
    assert torch.equal(result,x)
    result.square().sum().backward()
    bias_grad=block.mod[-1].bias.grad
    assert bias_grad is not None and bias_grad[64:96].abs().sum()>0 and bias_grad[160:192].abs().sum()>0
    network=DiT(side=16,width=48,depth=2,heads=4,checkpoint_blocks=True).to(device)
    z=torch.randn(2,4,16,16,device=device)
    output=network(z,torch.tensor([5,10],device=device),torch.tensor([0,1],device=device))
    assert output.shape==z.shape and torch.count_nonzero(output)==0
    output.square().mean().backward()
    with torch.device('meta'):
        full=DiT(side=16,width=384,depth=12,heads=6,checkpoint_blocks=False)
    params=sum(p.numel() for p in full.parameters())
    assert 30_000_000<params<40_000_000
    print(f'Controles: identidad adaLN-Zero, gradiente de compuertas, formas; DiT-S/2 {params:,} parámetros.',flush=True)
    del block,network,full,x,c,z,output
    if device.type=='cuda':torch.cuda.empty_cache()
    return params


def verify_full(device):
    if device.type!='cuda':raise ValueError('La prueba de memoria completa requiere CUDA')
    torch.manual_seed(2202)
    torch.cuda.reset_peak_memory_stats(device)
    model=DiT(side=16,width=384,depth=12,heads=6,checkpoint_blocks=True).to(device).train()
    ema=copy.deepcopy(model).requires_grad_(False)
    optimizer=torch.optim.AdamW(model.parameters(),lr=.0001)
    scaler=torch.amp.GradScaler('cuda')
    z=torch.randn(2,4,16,16,device=device);target=torch.randn_like(z)
    with torch.autocast(device_type='cuda',dtype=torch.float16):
        loss=F.mse_loss(model(z,torch.tensor([10,15],device=device),torch.tensor([3,7],device=device)).float(),target)
    scaler.scale(loss).backward();scaler.unscale_(optimizer)
    assert all(torch.isfinite(p.grad).all() for p in model.parameters() if p.grad is not None)
    scaler.step(optimizer);scaler.update()
    print(f'DiT-S/2 completo: paso forward/backward/AdamW, lote 2, pico CUDA {torch.cuda.max_memory_allocated()/2**20:.1f} MiB.',flush=True)
    del model,ema,optimizer,scaler,z,target,loss
    torch.cuda.empty_cache()


@torch.no_grad()
def sample(ema,bars,labels,steps,seed,device):
    T=len(bars)-1;ids=np.rint(np.linspace(T,0,steps+1)).astype(int)
    if np.any(np.diff(ids)>=0):raise ValueError('Demasiados pasos de muestreo')
    gen=torch.Generator(device=device).manual_seed(seed)
    out=[]
    for start in range(0,len(labels),4):
        y=labels[start:start+4].to(device)
        x=torch.randn((len(y),4,16,16),device=device,generator=gen)
        for t,s in zip(ids[:-1],ids[1:]):
            ts=torch.full((len(y),),int(t),device=device,dtype=torch.long)
            eps=ema(x,ts,y)
            bt,bs=float(bars[t]),float(bars[s])
            x0=(x-math.sqrt(1-bt)*eps)/math.sqrt(bt)
            x=math.sqrt(bs)*x0+math.sqrt(1-bs)*eps
        out.append(x.cpu())
    return torch.cat(out)


@torch.no_grad()
def decode_latents(vae,latents,device,scale):
    result=[]
    for start in range(0,len(latents),4):
        output=vae.decode(latents[start:start+4].to(device)/scale).sample
        result.append(((output+1)/2).cpu())
    return torch.cat(result)


def main():
    quick=os.environ.get('ORYON_QUICK')=='1'
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'dispositivo {device}; quick {quick}',flush=True)
    params=verify(device)
    if os.environ.get('ORYON_VERIFY_FULL')=='1':
        verify_full(device)
        return
    n_train,n_test=(16,8) if quick else (int(os.environ.get('ORYON_TRAIN_COUNT','2048')),
                                          int(os.environ.get('ORYON_EVAL_COUNT','128')))
    if not 8<=n_train<=50000 or not 2<=n_test<=1000:raise ValueError('Tamaños de muestra inválidos')
    dataset_train,dataset_test,selection=get_cifar(os.environ.get('ORYON_DATA_ROOT','./data'),quick,
                                                 os.environ.get('ORYON_CIFAR_PARQUET'),n_train,n_test)
    output=Path(os.environ.get('ORYON_OUTPUT_DIR','./dit-latent'));output.mkdir(parents=True,exist_ok=True)
    vae_id=os.environ.get('ORYON_VAE','stabilityai/sd-vae-ft-mse')
    vae_dir=Path(vae_id)
    if not vae_dir.is_dir():
        vae_dir=Path(snapshot_download(vae_id,local_files_only=os.environ.get('ORYON_OFFLINE')=='1',
                                      allow_patterns=['config.json','diffusion_pytorch_model.safetensors']))
    vae_weights=vae_dir/'diffusion_pytorch_model.safetensors'
    vae_config=vae_dir/'config.json'
    if not vae_weights.is_file() or not vae_config.is_file():
        raise ValueError('El snapshot VAE debe contener config.json y diffusion_pytorch_model.safetensors')
    vae_weight_hash,vae_config_hash=sha256(vae_weights),sha256(vae_config)
    vae=AutoencoderKL.from_pretrained(str(vae_dir),local_files_only=True,use_safetensors=True).to(device).eval().requires_grad_(False)
    scale=float(vae.config.scaling_factor)
    if not math.isfinite(scale) or scale<=0:raise ValueError('Escala VAE inválida')
    train_z,train_labels,_,_=encode_data(vae,dataset_train,4,device,scale,False)
    test_z,test_labels,real,recon=encode_data(vae,dataset_test,4,device,scale,True)
    assert train_z.shape==(n_train,4,16,16) and test_z.shape==(n_test,4,16,16)
    assert torch.isfinite(train_z).all() and torch.isfinite(recon).all()
    torch.save({'latents_scaled':train_z,'labels':train_labels,'vae':vae_id,'vae_weights_sha256':vae_weight_hash,'scale':scale,
                'posterior':'mode','split':'CIFAR-10 train'},output/'latents-train.pt')
    torch.save({'latents_scaled':test_z,'labels':test_labels,'vae':vae_id,'vae_weights_sha256':vae_weight_hash,'scale':scale,
                'posterior':'mode','split':'CIFAR-10 test'},output/'latents-test.pt')
    print(f'Latentes precomputados: train={n_train}, test={n_test}, escala={scale:.5f}, '
          f'varianza agregada train={train_z.var().item():.5f}.',flush=True)
    vae.to('cpu')
    if device.type=='cuda':torch.cuda.empty_cache()
    torch.manual_seed(2212)
    width,depth,heads=(48,2,4) if quick else (384,12,6)
    model=DiT(16,width,depth,heads,checkpoint_blocks=True).to(device)
    ema=copy.deepcopy(model).eval().requires_grad_(False)
    optimizer=torch.optim.AdamW(model.parameters(),lr=.0001)
    scaler=torch.amp.GradScaler('cuda',enabled=device.type=='cuda')
    loader=DataLoader(TensorDataset(train_z,train_labels),batch_size=2,shuffle=True,drop_last=True,
                      generator=torch.Generator().manual_seed(2213),num_workers=0)
    batches=iter(loader);rng=torch.Generator(device=device).manual_seed(2214)
    T=20 if quick else 1000;steps=2 if quick else int(os.environ.get('ORYON_UPDATES','20000'))
    accumulation=1 if quick else 4
    if steps<1:raise ValueError('ORYON_UPDATES debe ser positivo')
    bars=np.r_[1.,np.cumprod(1-np.linspace(.0001,.02,T,dtype=np.float64))]
    bars_tensor=torch.as_tensor(bars,device=device,dtype=torch.float32)
    effective=skipped=dropped=seen=0;history=[]
    for attempt in range(1,steps+1):
        optimizer.zero_grad(set_to_none=True);average=0.
        for _ in range(accumulation):
            try:z,y=next(batches)
            except StopIteration:batches=iter(loader);z,y=next(batches)
            z=z.to(device);y=y.to(device)
            dropped_mask=torch.rand((len(y),),device=device,generator=rng)<.1
            dropped+=int(dropped_mask.sum());seen+=len(y);y=torch.where(dropped_mask,10,y)
            t=torch.randint(1,T+1,(len(z),),generator=rng,device=device)
            noise=torch.randn(z.shape,device=device,generator=rng)
            b=bars_tensor[t,None,None,None];zt=b.sqrt()*z+(1-b).sqrt()*noise
            with torch.autocast(device_type=device.type,dtype=torch.float16,enabled=device.type=='cuda'):
                prediction=model(zt,t,y);loss=F.mse_loss(prediction.float(),noise.float())
            if not torch.isfinite(loss):raise FloatingPointError('Pérdida no finita')
            scaler.scale(loss/accumulation).backward();average+=loss.item()/accumulation
        scaler.unscale_(optimizer);torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
        old=scaler.get_scale();scaler.step(optimizer);scaler.update()
        if scaler.get_scale()<old:skipped+=1
        else:
            effective+=1;decay=min(.9999,(1+effective)/(10+effective))
            with torch.no_grad():
                for avg,current in zip(ema.parameters(),model.parameters(),strict=True):avg.mul_(decay).add_(current,alpha=1-decay)
        if attempt in (1,steps) or attempt%500==0:
            history.append({'attempt':attempt,'loss':average,'effective':effective,'skipped':skipped})
            print(f'Intento {attempt}: pérdida {average:.6f}, efectivos {effective}, saltados {skipped}',flush=True)
    if effective==0:raise RuntimeError('Ningún paso efectivo de entrenamiento')
    checkpoint={'model':model.state_dict(),'ema':ema.state_dict(),'optimizer':optimizer.state_dict(),
                'scaler':scaler.state_dict(),'width':width,'depth':depth,'heads':heads,'T':T,
                'vae':vae_id,'scale':scale,'effective':effective,'history':history}
    ckpt=output/'dit.pt';torch.save(checkpoint,ckpt)
    restored=torch.load(ckpt,map_location='cpu',weights_only=True)
    assert torch.equal(restored['ema']['final.weight'],ema.final.weight.cpu())
    del model,optimizer,scaler,checkpoint,restored,batches,loss,prediction
    ema.eval().checkpoint_blocks=False
    sampled=sample(ema,bars,test_labels,10 if quick else 30,2215,device)
    assert torch.isfinite(sampled).all()
    del ema
    if device.type=='cuda':torch.cuda.empty_cache()
    vae.to(device);generated=decode_latents(vae,sampled,device,scale)
    save_image(torch.cat([real[:4],recon[:4],generated[:4]]).clamp(0,1),output/'comparison.png',nrow=4)
    del vae
    if device.type=='cuda':torch.cuda.empty_cache()
    inception_path=Path(os.environ['ORYON_INCEPTION_PT'])
    if inception_path.name!='inception-2015-12-05.pt' or not inception_path.is_file():raise ValueError('Ruta Inception inválida')
    inception=InceptionV3W(str(inception_path.parent),download=False,resize_inside=False).to(device).eval()
    fr=image_features(real,inception,device);frec=image_features(recon,inception,device);fg=image_features(generated,inception,device)
    fid_rec=fid(fr,frec);fid_gen=fid(fr,fg)
    np.savez_compressed(output/'features.npz',reference=fr,reconstruction=frec,generated=fg)
    report={'quick':quick,'dataset':selection,'vae':vae_id,'vae_weights_sha256':vae_weight_hash,
            'vae_config_sha256':vae_config_hash,'vae_scale':scale,'latent_posterior':'mode',
            'input_resize':'CIFAR 32 a 128, bicúbico','latent_shape':[4,16,16],'train_count':n_train,
            'test_count':n_test,'full_model_parameters':params,'width':width,'depth':depth,'heads':heads,
            'patch':2,'learn_sigma':False,'train_attempts':steps,'effective':effective,'skipped_amp':skipped,
            'history':history,'label_dropout_probability':.1,'labels_dropped':dropped,'labels_seen':seen,
            'latent_train_variance':float(train_z.var()),'sample_seed':2215,
            'seeds':{'data_selection':2210,'initialization':2212,'data_shuffle':2213,
                     'noise_timestep_dropout':2214,'sampling':2215},'fid_reconstruction':fid_rec,
            'fid_generated':fid_gen,'inception_sha256':sha256(inception_path),'checkpoint_sha256':sha256(ckpt),
            'fid_protocol':'InceptionV3W clean-fid 0.1.35, RGB uint8, PIL bicúbico 299',
            'warning':'FID con muestras escasas sesgado; reconstrucción no es cota matemática universal.'}
    (output/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(f'FID reconstrucción={fid_rec:.4f}; FID generación={fid_gen:.4f}. Tamaño pequeño: no es benchmark.',flush=True)
    del inception
    if device.type=='cuda':torch.cuda.empty_cache()


if __name__=='__main__':main()
