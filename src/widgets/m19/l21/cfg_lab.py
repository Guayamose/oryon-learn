"""Conditional CIFAR diffusion and classifier-free guidance."""
import copy, os, math, json, hashlib, io
from pathlib import Path
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import torch
import torch.nn.functional as F
from torch import nn
from torch.utils.data import Dataset,DataLoader,Subset
from torchvision import datasets,transforms
from torchvision.utils import save_image
from PIL import Image
from cleanfid.inception_torchscript import InceptionV3W
from cleanfid.resize import build_resizer
torch.set_num_threads(2)

def groups(channels):
    return math.gcd(32, channels)


class AdaResidual(nn.Module):
    def __init__(self, channels, embedding):
        super().__init__()
        self.norm1 = nn.GroupNorm(groups(channels), channels)
        self.conv1 = nn.Conv2d(channels, channels, 3, padding=1)
        self.norm2 = nn.GroupNorm(groups(channels), channels, affine=False)
        self.condition = nn.Linear(embedding, 2 * channels)
        self.conv2 = nn.Conv2d(channels, channels, 3, padding=1)

    def forward(self, x, embedding):
        h = self.conv1(F.silu(self.norm1(x)))
        scale, shift = self.condition(embedding).chunk(2, dim=1)
        h = self.norm2(h) * (1 + scale[:, :, None, None]) + shift[:, :, None, None]
        return x + self.conv2(F.silu(h))


class SpatialAttention(nn.Module):
    """Atención de producto escalar solo en mapas de 16×16 y 8×8."""
    def __init__(self, channels, head_dim=32):
        super().__init__()
        self.heads = max(1, channels // min(head_dim, channels))
        if channels % self.heads:
            raise ValueError('Los canales deben dividirse entre las cabezas')
        self.norm = nn.GroupNorm(groups(channels), channels)
        self.qkv = nn.Conv2d(channels, 3 * channels, 1)
        self.output = nn.Conv2d(channels, channels, 1)

    def forward(self, x):
        batch, channels, height, width = x.shape
        q, k, v = self.qkv(self.norm(x)).chunk(3, dim=1)
        def arrange(z):
            return z.reshape(batch, self.heads, channels // self.heads, height * width).transpose(2, 3)
        h = F.scaled_dot_product_attention(arrange(q), arrange(k), arrange(v))
        h = h.transpose(2, 3).reshape(batch, channels, height, width)
        return x + self.output(h)


class DiffusionUNet(nn.Module):
    """CIFAR 32×32, niveles 32/16/8; ancho 128 en el modo completo."""
    def __init__(self, width=128):
        super().__init__()
        if width < 8 or width % 8:
            raise ValueError('El ancho debe ser un múltiplo de ocho')
        embedding = 4 * width
        self.width = width
        self.time = nn.Sequential(nn.Linear(width, embedding), nn.SiLU(), nn.Linear(embedding, embedding))
        self.label = nn.Embedding(11, embedding)
        self.input = nn.Conv2d(3, width, 3, padding=1)
        self.enc32a = AdaResidual(width, embedding)
        self.enc32b = AdaResidual(width, embedding)
        self.down16 = nn.Conv2d(width, 2 * width, 3, stride=2, padding=1)
        self.enc16a = AdaResidual(2 * width, embedding)
        self.enc16b = AdaResidual(2 * width, embedding)
        self.attn16_down = SpatialAttention(2 * width)
        self.down8 = nn.Conv2d(2 * width, 3 * width, 3, stride=2, padding=1)
        self.mid8a = AdaResidual(3 * width, embedding)
        self.attn8 = SpatialAttention(3 * width)
        self.mid8b = AdaResidual(3 * width, embedding)
        self.up16 = nn.ConvTranspose2d(3 * width, 2 * width, 4, stride=2, padding=1)
        self.merge16 = nn.Conv2d(4 * width, 2 * width, 1)
        self.dec16a = AdaResidual(2 * width, embedding)
        self.dec16b = AdaResidual(2 * width, embedding)
        self.attn16_up = SpatialAttention(2 * width)
        self.up32 = nn.ConvTranspose2d(2 * width, width, 4, stride=2, padding=1)
        self.merge32 = nn.Conv2d(2 * width, width, 1)
        self.dec32a = AdaResidual(width, embedding)
        self.dec32b = AdaResidual(width, embedding)
        self.out_norm = nn.GroupNorm(groups(width), width)
        self.output = nn.Conv2d(width, 3, 3, padding=1)

    def forward(self, x, t, T, labels):
        half = self.width // 2
        freq = torch.exp(torch.linspace(0, -math.log(10000), half, device=x.device, dtype=x.dtype))
        phase = (t.to(x.dtype) * (1000. / T))[:, None] * freq[None]
        emb = self.time(torch.cat((phase.sin(), phase.cos()), dim=1)) + self.label(labels)
        h = self.input(x)
        s32 = self.enc32b(self.enc32a(h, emb), emb)
        h = self.down16(s32)
        s16 = self.attn16_down(self.enc16b(self.enc16a(h, emb), emb))
        h = self.mid8a(self.down8(s16), emb)
        h = self.mid8b(self.attn8(h), emb)
        h = self.merge16(torch.cat((self.up16(h), s16), dim=1))
        h = self.attn16_up(self.dec16b(self.dec16a(h, emb), emb))
        h = self.merge32(torch.cat((self.up32(h), s32), dim=1))
        h = self.dec32b(self.dec32a(h, emb), emb)
        return self.output(F.silu(self.out_norm(h)))


def make_schedule(kind, T, device, zero_terminal=False):
    if T < 2 or kind not in ('linear', 'cosine'):
        raise ValueError('Calendario o número de pasos inválidos')
    if kind == 'linear':
        beta = torch.linspace(1e-4, .02, T, dtype=torch.float64, device=device)
    else:
        t = torch.arange(T + 1, dtype=torch.float64, device=device) / T
        f = torch.cos((t + .008) / 1.008 * math.pi / 2).square()
        beta = (1 - f[1:] / f[:-1]).clamp(max=.999)
    bar = torch.cumprod(1 - beta, dim=0)
    if zero_terminal:
        a = bar.sqrt()
        # Preserva el primer nivel ruidoso, no el índice t=0 que se añade después.
        a = (a - a[-1]) * a[0] / (a[0] - a[-1])
        bar = a.square()
        previous = torch.cat((torch.ones(1, dtype=bar.dtype, device=device), bar[:-1]))
        beta = 1 - bar / previous
    beta = torch.cat((torch.zeros(1, dtype=beta.dtype, device=device), beta))
    bar = torch.cat((torch.ones(1, dtype=bar.dtype, device=device), bar))
    previous = torch.cat((bar[:1], bar[:-1]))
    return {'T': T, 'kind': kind, 'beta': beta, 'bar': bar, 'previous': previous,
            'zero_terminal': zero_terminal}


def hash_file(path):
    digest = hashlib.sha256()
    with open(path,'rb') as f:
        for block in iter(lambda: f.read(1024*1024),b''): digest.update(block)
    return digest.hexdigest()


class TinyParquet(Dataset):
    def __init__(self, folder, split, count, class_id=None):
        import pyarrow.parquet as pq
        self.rows, self.used = [], []
        for path in sorted(Path(folder).glob(f'{split}-*.parquet')):
            self.used.append(str(path))
            for batch in pq.ParquetFile(path).iter_batches(batch_size=128, columns=['img','label']):
                for row in batch.to_pylist():
                    if class_id is None or row['label'] == class_id:
                        self.rows.append((row['img']['bytes'], int(row['label'])))
                        if len(self.rows) == count: break
                if len(self.rows) == count: break
            if len(self.rows) == count: break
        if len(self.rows) < count: raise ValueError('Faltan filas CIFAR en parquet')
    def __len__(self): return len(self.rows)
    def __getitem__(self, index):
        img,label = self.rows[index]
        with Image.open(io.BytesIO(img)) as image:
            return transforms.ToTensor()(image.convert('RGB')), label


def datasets_cifar(root, quick, parquet, n, target):
    if parquet:
        if not quick: raise ValueError('Parquet solo se usa en modo corto')
        train = TinyParquet(parquet, 'train', 64)
        test = TinyParquet(parquet, 'test', n, target)
        return train, test, {'source':'parquet CIFAR-10', 'train':'primeras 64 filas',
                             'test':f'primeras {n} filas de clase {target}',
                             'files':[{'name':Path(p).name,'sha256':hash_file(p)} for p in train.used+test.used]}
    train = datasets.CIFAR10(root, train=True, download=True, transform=transforms.ToTensor())
    test = datasets.CIFAR10(root, train=False, download=True, transform=transforms.ToTensor())
    indexes = [i for i,label in enumerate(test.targets) if label == target][:n]
    if len(indexes) < n: raise ValueError('No hay suficientes imágenes de test de la clase')
    if quick:
        ids = torch.randperm(len(train),generator=torch.Generator().manual_seed(2110))[:64].tolist()
        train = Subset(train,ids)
    return train, Subset(test,indexes), {'source':'torchvision CIFAR-10','train':'64 permutadas' if quick else 'todas',
                                        'test':f'primeras {n} de clase {target}','selection_seed':2110 if quick else None}


def guided(model, x, t, T, labels, w, use_interval):
    # Convención Ho-Salimans: w=0 equivale al condicional.
    active = not use_interval or .2 <= float(t[0])/T <= .8
    if w == 0 or not active:
        return model(x,t,T,labels), 1, len(x)
    null = torch.full_like(labels,10)
    both = model(torch.cat([x,x]),torch.cat([t,t]),T,torch.cat([labels,null]))
    cond, uncond = both.chunk(2)
    return (1+w)*cond-w*uncond, 1, 2*len(x)


def denoise_step(model,x,t,s,bars,labels,w,use_interval):
    times = torch.full((len(x),),t,device=x.device,dtype=torch.long)
    eps,calls,examples = guided(model,x,times,len(bars)-1,labels,w,use_interval)
    bt,bs = float(bars[t]),float(bars[s]); a,b = math.sqrt(bt),math.sqrt(1-bt)
    x0 = (x-b*eps)/a
    return math.sqrt(bs)*x0+math.sqrt(1-bs)*eps,calls,examples


@torch.no_grad()
def sample(model,bars,initial,labels,w,use_interval,steps):
    T=len(bars)-1
    ids=np.rint(np.linspace(T,0,steps+1)).astype(int)
    if np.any(np.diff(ids)>=0): raise ValueError('Demasiados pasos')
    x=initial.clone(); calls=examples=0
    for t,s in zip(ids[:-1],ids[1:]):
        x,c,e=denoise_step(model,x,int(t),int(s),bars,labels,w,use_interval)
        calls+=c;examples+=e
    if not torch.isfinite(x).all(): raise FloatingPointError('Muestra CFG no finita')
    return x,calls,examples


@torch.no_grad()
def sdedit(model,bars,original,labels,t0,steps,seed):
    gen=torch.Generator(device=original.device).manual_seed(seed)
    b=float(bars[t0]); noise=torch.randn(original.shape,device=original.device,generator=gen)
    x=math.sqrt(b)*original+math.sqrt(1-b)*noise
    for t,s in zip(np.rint(np.linspace(t0,0,steps+1)).astype(int)[:-1],
                   np.rint(np.linspace(t0,0,steps+1)).astype(int)[1:]):
        x,_,_=denoise_step(model,x,int(t),int(s),bars,labels,0.,False)
    return x


@torch.no_grad()
def inpaint(model,bars,original,known,labels,seed,repeats):
    # known=1: píxel observado; reverso DDPM y reemplazo en el nivel de destino.
    T=len(bars)-1; gen=torch.Generator(device=original.device).manual_seed(seed)
    x=torch.randn(original.shape,device=original.device,generator=gen)
    for t in range(T,0,-1):
        s=t-1
        for u in range(repeats if s>0 else 1):
            proposal=ancestral_step(model,x,t,bars,labels,gen)
            if torch.any(known):
                b=float(bars[s]); noise=torch.randn(x.shape,device=x.device,generator=gen) if s else torch.zeros_like(x)
                observed=math.sqrt(b)*original+math.sqrt(1-b)*noise
                x=known*observed+(1-known)*proposal
            else:
                x=proposal
            if u+1<repeats and s>0:
                ratio=float(bars[t]/bars[s]); noise=torch.randn(x.shape,device=x.device,generator=gen)
                x=math.sqrt(ratio)*x+math.sqrt(1-ratio)*noise
    return x


def ancestral_step(model,x,t,bars,labels,gen):
    s=t-1; bt=float(bars[t]); bs=float(bars[s]); ratio=bt/bs
    ts=torch.full((len(x),),t,device=x.device,dtype=torch.long)
    eps,_,_=guided(model,x,ts,len(bars)-1,labels,0.,False)
    x0=(x-math.sqrt(1-bt)*eps)/math.sqrt(bt)
    mean=math.sqrt(bs)*(1-ratio)/(1-bt)*x0+math.sqrt(ratio)*(1-bs)/(1-bt)*x
    variance=(1-bs)*(1-ratio)/(1-bt)
    noise=torch.randn(x.shape,device=x.device,generator=gen) if s else torch.zeros_like(x)
    return mean+math.sqrt(max(0.,variance))*noise


def low_rank_fid(real,fake):
    a,b=np.asarray(real,np.float64),np.asarray(fake,np.float64)
    x,y=a-a.mean(0),b-b.mean(0)
    cross=np.linalg.svd(x@y.T,compute_uv=False).sum()/math.sqrt((len(x)-1)*(len(y)-1))
    fid=np.square(a.mean(0)-b.mean(0)).sum()+(x*x).sum()/(len(x)-1)+(y*y).sum()/(len(y)-1)-2*cross
    if fid < -1e-7: raise ValueError('FID negativo fuera de tolerancia')
    return max(float(fid),0.)


def precision_recall(real,fake,k=3):
    from scipy.spatial.distance import cdist
    if min(len(real),len(fake))<=k: raise ValueError('Se necesitan más de k muestras')
    rr=cdist(real,real,'sqeuclidean'); ff=cdist(fake,fake,'sqeuclidean')
    # La diagonal propia se excluye, incluso cuando existen ejemplos duplicados.
    np.fill_diagonal(rr,np.inf);np.fill_diagonal(ff,np.inf)
    rad_r=np.partition(rr,k-1,axis=1)[:,k-1];rad_f=np.partition(ff,k-1,axis=1)[:,k-1]
    cross=cdist(real,fake,'sqeuclidean')
    return float(np.any(cross<=rad_r[:,None],axis=0).mean()),float(np.any(cross<=rad_f[None,:],axis=1).mean())


def image_features(images, inception, device):
    resize=build_resizer('clean'); chunks=[]
    with torch.inference_mode():
        for start in range(0,len(images),4):
            pixels=(images[start:start+4].clamp(0,1)*255).round().to(torch.uint8)
            arrays=pixels.permute(0,2,3,1).cpu().numpy()
            resized=np.stack([resize(a).transpose(2,0,1) for a in arrays])
            chunks.append(inception(torch.from_numpy(resized).to(device)).cpu().numpy())
    return np.concatenate(chunks)


@torch.no_grad()
def verify(device):
    torch.manual_seed(2101)
    model=DiffusionUNet(8).to(device).eval()
    x=torch.randn((2,3,8,8),device=device)
    labels=torch.tensor([3,8],device=device)
    t=torch.tensor([10,10],device=device)
    cond=model(x,t,20,labels); uncond=model(x,t,20,torch.full_like(labels,10))
    combined,calls,examples=guided(model,x,t,20,labels,2.,False)
    error=float((combined-(3*cond-2*uncond)).abs().max())
    assert calls==1 and examples==4 and torch.allclose(combined,3*cond-2*uncond,atol=8e-5,rtol=2e-5)
    assert torch.allclose(guided(model,x,t,20,labels,0.,False)[0],cond,atol=2e-6,rtol=1e-5)
    assert torch.allclose(guided(model,x,torch.tensor([19,19],device=device),20,labels,5.,True)[0],
                          model(x,torch.tensor([19,19],device=device),20,labels),atol=2e-6,rtol=1e-5)
    assert torch.allclose(guided(model,x,t,20,torch.full_like(labels,10),5.,False)[0],uncond,atol=8e-5,rtol=2e-5)
    bars=make_schedule('linear',4,'cpu')['bar'].numpy()
    known=torch.ones_like(x); null=torch.full_like(labels,10)
    painted=inpaint(model,bars,x,known,null,2111,2)
    assert torch.equal(painted,x)
    none=torch.zeros_like(x)
    painted=inpaint(model,bars,x,none,null,2111,1)
    gen=torch.Generator(device=device).manual_seed(2111)
    initial=torch.randn(x.shape,device=device,generator=gen)
    baseline=initial
    for time in range(4,0,-1): baseline=ancestral_step(model,baseline,time,bars,null,gen)
    assert torch.allclose(painted,baseline,atol=1e-6)
    half=known.clone();half[:,:,:,half.shape[-1]//2:]=0
    painted=inpaint(model,bars,x,half,null,2111,2)
    assert torch.equal(painted*half,x*half) and torch.isfinite(painted).all()
    r=np.array([[0.,0.],[1.,0.],[0.,1.],[1.,1.],[.5,.5]])
    p,q=precision_recall(r,r,k=3)
    assert p==1 and q==1 and low_rank_fid(r,r)<1e-10
    print(f'Controles: lote doble frente a dos pases (error máximo {error:.2g}), intervalo, w=0, máscaras y métricas.',flush=True)
    del model


def main():
    quick=os.environ.get('ORYON_QUICK')=='1'
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'dispositivo {device}; quick {quick}',flush=True)
    inception_path=Path(os.environ.get('ORYON_INCEPTION_PT',''))
    if inception_path.name!='inception-2015-12-05.pt' or not inception_path.is_file():
        raise ValueError('ORYON_INCEPTION_PT debe nombrar el archivo inception-2015-12-05.pt existente')
    verify(device)
    n=8 if quick else int(os.environ.get('ORYON_EVAL_COUNT','128'))
    if not 4 <= n <= 1000: raise ValueError('ORYON_EVAL_COUNT debe estar entre 4 y 1000')
    target=3 # gato en CIFAR-10
    parquet=os.environ.get('ORYON_CIFAR_PARQUET')
    train,test,source=datasets_cifar(os.environ.get('ORYON_DATA_ROOT','./data'),quick,parquet,n,target)
    output=Path(os.environ.get('ORYON_OUTPUT_DIR','./cfg-cifar'));output.mkdir(parents=True,exist_ok=True)
    T,width,micro,accum,attempts=(20,8,4,1,20) if quick else (1000,128,8,4,int(os.environ.get('ORYON_UPDATES','50000')))
    if attempts<1: raise ValueError('ORYON_UPDATES debe ser positivo')
    bars=make_schedule('linear',T,'cpu')['bar'].numpy()
    checkpoint_path=os.environ.get('ORYON_PREVIOUS_CKPT')
    torch.manual_seed(2112)
    model=DiffusionUNet(width).to(device)
    if checkpoint_path:
        previous=torch.load(checkpoint_path,map_location='cpu',weights_only=True)
        if previous['width']!=width or previous['parameterization']!='epsilon' or previous['schedule']!='linear' or previous['T']!=T or previous.get('zero_terminal',False):
            raise ValueError('El checkpoint previo debe ser EMA epsilon/lineal con T, anchura y calendario compatibles')
        loaded=model.load_state_dict(previous['ema'],strict=False)
        assert set(loaded.missing_keys)=={'label.weight'} and not loaded.unexpected_keys
        del previous
    initial_label_weights=model.label.weight.detach().clone()
    ema=copy.deepcopy(model).eval().requires_grad_(False)
    optimizer=torch.optim.AdamW(model.parameters(),lr=.0002)
    scaler=torch.amp.GradScaler('cuda',enabled=device.type=='cuda')
    loader=DataLoader(train,batch_size=micro,shuffle=True,drop_last=True,num_workers=0,
                      generator=torch.Generator().manual_seed(2113))
    batches=iter(loader); rng=torch.Generator(device=device).manual_seed(2114)
    completed=skipped=dropped=seen=0; history=[]
    for attempt in range(1,attempts+1):
        optimizer.zero_grad(set_to_none=True); running=0.
        for _ in range(accum):
            try: images,labels=next(batches)
            except StopIteration: batches=iter(loader);images,labels=next(batches)
            images=images.to(device)*2-1;labels=labels.to(device)
            missing=torch.rand((len(labels),),device=device,generator=rng)<.1
            dropped+=int(missing.sum()); seen+=len(labels)
            labels=torch.where(missing,10,labels)
            t=torch.randint(1,T+1,(len(images),),device=device,generator=rng)
            noise=torch.randn(images.shape,device=device,generator=rng)
            bar=torch.as_tensor(bars,device=device,dtype=images.dtype)[t,None,None,None]
            xt=bar.sqrt()*images+(1-bar).sqrt()*noise
            with torch.autocast(device_type=device.type,dtype=torch.float16,enabled=device.type=='cuda'):
                prediction=model(xt,t,T,labels)
                loss=F.mse_loss(prediction.float(),noise.float())
            if not torch.isfinite(loss):raise FloatingPointError('Pérdida no finita')
            scaler.scale(loss/accum).backward();running+=loss.item()/accum
        scaler.unscale_(optimizer);torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
        old_scale=scaler.get_scale();scaler.step(optimizer);scaler.update()
        if scaler.get_scale()<old_scale:skipped+=1
        else:
            completed+=1; decay=min(.9999,(1+completed)/(10+completed))
            with torch.no_grad():
                for average,current in zip(ema.parameters(),model.parameters(),strict=True):
                    average.mul_(decay).add_(current,alpha=1-decay)
        if attempt in (1,attempts) or attempt%500==0:
            history.append({'attempt':attempt,'loss':running,'effective_updates':completed,'skipped_amp':skipped})
            print(f'intento {attempt}: pérdida {running:.6f}, efectivos {completed}, saltados {skipped}',flush=True)
    checkpoint={'model':model.state_dict(),'ema':ema.state_dict(),'optimizer':optimizer.state_dict(),
                'scaler':scaler.state_dict(),'width':width,'T':T,'schedule':'linear',
                'parameterization':'epsilon','drop_probability':.1,'attempts':attempts,
                'effective_updates':completed,'skipped_amp':skipped,'history':history}
    if completed==0 or torch.equal(initial_label_weights,model.label.weight.detach()):
        raise RuntimeError('No hubo actualización efectiva del embedding de clase')
    ckpt=output/'conditional.pt';torch.save(checkpoint,ckpt)
    loaded=torch.load(ckpt,map_location='cpu',weights_only=True)
    assert torch.equal(loaded['ema']['label.weight'],ema.label.weight.cpu())
    del model,optimizer,scaler,checkpoint,loaded,batches,loss,images,noise,xt,prediction,initial_label_weights
    del average,current,labels,missing,t,bar
    if device.type=='cuda':torch.cuda.empty_cache()
    inception=InceptionV3W(str(inception_path.parent),download=False,resize_inside=False).to(device).eval()
    real=torch.stack([test[i][0] for i in range(n)])
    reference=image_features(real,inception,device)
    steps=20 if quick else 30
    records=[];all_features={'reference':reference}
    for w in (0,1,3,7,15):
        for limited in (False,True):
            gen=torch.Generator(device=device).manual_seed(2115)
            pieces=[];nfe=None; processed=0
            for offset in range(0,n,4):
                size=min(4,n-offset)
                initial=torch.randn((size,3,32,32),device=device,generator=gen)
                labels=torch.full((size,),target,device=device,dtype=torch.long)
                out,calls,examples=sample(ema,bars,initial,labels,w,limited,steps)
                nfe=calls if nfe is None else nfe
                processed+=examples;pieces.append(out.cpu())
            fake=torch.cat(pieces);outside=float(((fake < -1)|(fake > 1)).float().mean())
            feats=image_features((fake+1)/2,inception,device);fid=low_rank_fid(reference,feats)
            precision,recall=precision_recall(reference,feats,k=3)
            name=f'w{w}-{("interval" if limited else "full")}'
            all_features[name]=feats
            save_image(((fake[:8]+1)/2).clamp(0,1),output/f'{name}.png',nrow=4)
            records.append({'w':w,'interval':limited,'fid':fid,'precision':precision,'recall':recall,
                            'outside_fraction':outside,'calls_per_batch':nfe,
                            'network_examples_total':processed,'image':f'{name}.png'})
            print(f'{name}: FID={fid:.4f}, precisión={precision:.3f}, cobertura={recall:.3f}, fuera={outside:.3f}',flush=True)
    np.savez_compressed(output/'features.npz',**all_features)
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig,ax=plt.subplots()
    for limited in (False,True):
        rows=[row for row in records if row['interval']==limited]
        ax.plot([row['precision'] for row in rows],[row['fid'] for row in rows],'o-',
                label='intervalo' if limited else 'guía completa')
        for row in rows: ax.annotate(f"w={row['w']}",(row['precision'],row['fid']))
    ax.set(xlabel='Precisión kNN en Inception',ylabel='FID estimado',title=f'Clase gato, {n} imágenes')
    ax.legend();fig.tight_layout();fig.savefig(output/'fid-vs-precision.png',dpi=150);plt.close(fig)
    original=real[:1].to(device)*2-1;null=torch.full((1,),10,device=device,dtype=torch.long)
    strength=max(2,T//2)
    edited=sdedit(ema,bars,original,null,strength,min(strength,steps),2116)
    mask=torch.ones_like(original);mask[:,:,:,16:]=0
    basic=inpaint(ema,bars,original,mask,null,2117,1)
    repaint=inpaint(ema,bars,original,mask,null,2117,2)
    assert torch.equal(basic*mask,original*mask) and torch.equal(repaint*mask,original*mask)
    save_image(torch.cat([(original+1)/2,(edited+1)/2,(basic+1)/2,(repaint+1)/2]).clamp(0,1),output/'editing.png',nrow=4)
    report={'quick':quick,'dataset':source,'target_class':target,'target_name':'gato',
            'reference_count':n,'generated_per_case':n,'width':width,'T':T,'ddim_steps':steps,
            'attempts':attempts,'effective_updates':completed,'skipped_amp':skipped,
            'drop_probability':.1,'dropped':dropped,'labels_seen':seen,'history':history,
            'checkpoint_sha256':hash_file(ckpt),'inception_sha256':hash_file(inception_path),
            'previous_checkpoint_sha256':hash_file(checkpoint_path) if checkpoint_path else None,
            'sampler_seed':2115,'training_seed':2112,'batch_seed':2113,'noise_seed':2114,
            'sdedit_seed':2116,'inpainting_seed':2117,'sdedit_t0':strength,
            'interval_t_over_T':[.2,.8],'guidance_convention':'condicional + w*(condicional - incondicional)',
            'feature_protocol':'InceptionV3W clean-fid 0.1.35, RGB uint8, PIL bicubico 299',
            'precision_recall':'k=3, bolas k-vecinos en características Inception de clase 3',
            'repaint':'máscara 1 conocida; reemplazo a nivel destino y 2 ciclos locales de salto',
            'cases':records,'warning':'Ensayo pequeño: FID sesgado, kNN inestable y no demuestra calidad.'}
    (output/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Sin evaluar calidad con este presupuesto corto; métricas de muestra finita sesgadas.',flush=True)
    del ema,inception,train,test,loader,initial,out,labels,original,null,edited,mask,basic,repaint
    if device.type=='cuda':torch.cuda.empty_cache()


if __name__=='__main__': main()



