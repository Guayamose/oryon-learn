"""CIFAR y MNIST: flow matching y difusion con la misma U-Net."""
import copy, hashlib, io, json, math, os
from pathlib import Path
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import torch
import torch.nn.functional as F
from torch import nn
from torch.utils.data import DataLoader,Dataset,Subset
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

    def forward(self, x, t, T):
        half = self.width // 2
        freq = torch.exp(torch.linspace(0, -math.log(10000), half, device=x.device, dtype=x.dtype))
        phase = (t.to(x.dtype) * (1000. / T))[:, None] * freq[None]
        emb = self.time(torch.cat((phase.sin(), phase.cos()), dim=1))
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



def grid(T, n):
    if n < 2 or n > T:
        raise ValueError('Los pasos deben estar entre 2 y T')
    ids = np.rint(np.linspace(T, 1, n)).astype(int)
    if len(set(ids)) != n:
        raise ValueError('La malla contiene tiempos repetidos')
    return ids.tolist()


def estimate(model, x, t, abar, T, parameterization):
    a, s = math.sqrt(abar), math.sqrt(1 - abar)
    raw = model(x, torch.full((len(x),), float(t), device=x.device), T)
    if parameterization == 'epsilon':
        if a == 0:
            raise ValueError('Salida epsilon no admite α terminal cero')
        eps, x0 = raw, (x - s * raw) / a
    elif parameterization == 'v':
        x0, eps = a * x - s * raw, s * x + a * raw
    else:
        raise ValueError('Salida desconocida')
    return x0, eps


def get_bar(bars, t):
    # Interpolación de log ᾱ entre índices ruidosos válidos; nunca extrapola.
    if not 1 <= t <= len(bars)-1:
        raise ValueError('Tiempo fuera de la tabla de entrenamiento')
    low = int(math.floor(t)); high = min(low + 1, len(bars)-1)
    if abs(t-low) < 1e-12:
        if bars[low] <= 0: raise ValueError('α es cero en ese tiempo')
        return bars[low]
    if bars[low] <= 0 or bars[high] <= 0:
        raise ValueError('La malla continua no admite α terminal cero')
    return math.exp((high-t)*math.log(bars[low]) + (t-low)*math.log(bars[high])) if high != low else bars[low]


def time_for_ratio(bars, ratio):
    finite = bars[1:][bars[1:] > 0]
    ratios = np.sqrt((1-finite)/finite)
    if ratio < ratios[0]-1e-10 or ratio > ratios[-1]+1e-10:
        raise ValueError('σ/α fuera de la tabla')
    # Interpolación consistente con log ᾱ, no con σ/α.
    target_bar = 1/(1+ratio**2)
    return float(np.interp(math.log(target_bar), np.log(finite[::-1]), np.arange(len(finite), 0, -1)))


@torch.no_grad()
def generate(model, bars, parameterization, ids, method, initial, generator):
    T = len(bars)-1
    x = initial.clone()
    nfe = 0
    previous_x0, previous_lambda = None, None
    for j, t in enumerate(ids):
        nxt = ids[j+1] if j+1 < len(ids) else 0
        a_t, s_t = math.sqrt(bars[t]), math.sqrt(1-bars[t])
        a_n, s_n = math.sqrt(bars[nxt]), math.sqrt(1-bars[nxt])
        x0, eps = estimate(model, x, t, bars[t], T, parameterization)
        nfe += 1
        if nxt == 0:
            x = x0
        elif method == 'ddim':
            x = a_n*x0 + s_n*eps
        elif method == 'ddpm':
            # Posterior q(x_s|x_t,x0) de una transición saltada.
            ratio = bars[t]/bars[nxt]
            variance = (1-bars[nxt])/(1-bars[t])*(1-ratio)
            mean = a_n*(1-ratio)/(1-bars[t])*x0 + math.sqrt(ratio)*(1-bars[nxt])/(1-bars[t])*x
            x = mean + math.sqrt(max(0., variance))*torch.randn(x.shape, device=x.device, generator=generator)
        elif method == 'heun':
            # VE reescalada y=x/α, r=σ/α, dy/dr=εθ.
            r_t, r_n = s_t/a_t, s_n/a_n
            y = x/a_t
            proposal = y + (r_n-r_t)*eps
            _, eps_next = estimate(model, a_n*proposal, nxt, bars[nxt], T, parameterization)
            nfe += 1
            x = a_n*(y + .5*(r_n-r_t)*(eps+eps_next))
        elif method == 'dpmpp2m':
            # DPM-Solver++ multistep segundo orden, midpoint, λ=log(α/σ).
            lam_t, lam_n = math.log(a_t/s_t), math.log(a_n/s_n)
            h = lam_n-lam_t
            corrected = x0
            if previous_x0 is not None:
                r = (lam_t-previous_lambda)/h
                corrected = x0 + .5*(x0-previous_x0)/r
            x = (s_n/s_t)*x - a_n*math.expm1(-h)*corrected
            previous_x0, previous_lambda = x0, lam_t
        else:
            raise ValueError('Sampler desconocido')
        if not torch.isfinite(x).all():
            raise FloatingPointError('Muestra no finita')
    return x, nfe


def sha256(path):
    d=hashlib.sha256()
    with open(path,'rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):d.update(block)
    return d.hexdigest()


class ParquetCifar(Dataset):
    def __init__(self,folder,split,count):
        import pyarrow.parquet as pq
        self.rows=[];self.files=[]
        for path in sorted(Path(folder).glob(f'{split}-*.parquet')):
            self.files.append(str(path))
            for batch in pq.ParquetFile(path).iter_batches(batch_size=128,columns=['img']):
                self.rows.extend(row['img']['bytes'] for row in batch.to_pylist())
                if len(self.rows)>=count:break
            if len(self.rows)>=count:break
        if len(self.rows)<count:raise ValueError('Faltan imágenes en parquet')
        self.rows=self.rows[:count]
    def __len__(self):return len(self.rows)
    def __getitem__(self,index):
        with Image.open(io.BytesIO(self.rows[index])) as img:
            return transforms.ToTensor()(img.convert('RGB')),0


def get_data(name,root,quick,parquet,n_train,n_test):
    if name=='cifar' and parquet:
        if not quick:raise ValueError('Parquet está permitido solo en quick')
        train=ParquetCifar(parquet,'train',n_train);test=ParquetCifar(parquet,'test',n_test)
        return train,test,{'source':'parquet CIFAR-10','train':'primeras filas','test':'primeras filas',
                           'files':[{'name':Path(p).name,'sha256':sha256(p)} for p in train.files+test.files]}
    if name=='cifar':
        train=datasets.CIFAR10(root,train=True,download=True,transform=transforms.ToTensor())
        test=datasets.CIFAR10(root,train=False,download=True,transform=transforms.ToTensor())
    elif name=='mnist':
        transform=transforms.Compose([transforms.Resize((32,32)),transforms.Grayscale(num_output_channels=3),transforms.ToTensor()])
        train=datasets.MNIST(root,train=True,download=True,transform=transform)
        test=datasets.MNIST(root,train=False,download=True,transform=transform)
    else:raise ValueError('Dataset desconocido')
    indices=torch.randperm(len(train),generator=torch.Generator().manual_seed(2310))[:n_train].tolist()
    return Subset(train,indices),Subset(test,range(n_test)),{'source':name+' torchvision',
           'train':'subconjunto permutado con semilla 2310','test':'primeras filas'}


def fid(real,fake):
    a,b=np.asarray(real,np.float64),np.asarray(fake,np.float64)
    x,y=a-a.mean(0),b-b.mean(0)
    cross=np.linalg.svd(x@y.T,compute_uv=False).sum()/math.sqrt((len(x)-1)*(len(y)-1))
    value=np.square(a.mean(0)-b.mean(0)).sum()+(x*x).sum()/(len(x)-1)+(y*y).sum()/(len(y)-1)-2*cross
    if value < -1e-7:raise ValueError('FID negativo fuera de tolerancia')
    return max(float(value),0.)


def image_features(images,inception,device):
    resize=build_resizer('clean');features=[]
    with torch.inference_mode():
        for start in range(0,len(images),4):
            pixels=(images[start:start+4].clamp(0,1)*255).round().to(torch.uint8)
            arr=pixels.permute(0,2,3,1).cpu().numpy()
            resized=np.stack([resize(a).transpose(2,0,1) for a in arr])
            features.append(inception(torch.from_numpy(resized).to(device)).cpu().numpy())
    return np.concatenate(features)


@torch.no_grad()
def flow_sample(model,initial,method,intervals):
    x=initial.clone();dt=1/intervals;calls=0
    for i in range(intervals):
        t=torch.full((len(x),),i*dt*1000,device=x.device)
        v=model(x,t,1000);calls+=1
        if method=='euler':x=x+dt*v
        elif method=='heun':
            nxt=torch.full((len(x),),(i+1)*dt*1000,device=x.device)
            v_next=model(x+dt*v,nxt,1000);calls+=1
            x=x+.5*dt*(v+v_next)
        else:raise ValueError('Solver de flujo desconocido')
    if not torch.isfinite(x).all():raise FloatingPointError('Flujo no finito')
    return x,calls


def verify(device):
    # Para x1=3 fijo, en x=.5*x0+.5*x1 y x=1.5, x0=0 y la velocidad es 3.
    x1=torch.tensor([3.],device=device);x0=torch.tensor([0.],device=device);t=.5
    xt=(1-t)*x0+t*x1
    assert torch.allclose(xt,torch.tensor([1.5],device=device)) and torch.allclose(x1-x0,torch.tensor([3.],device=device))
    class Constant(nn.Module):
        def forward(self,x,t,T):return torch.ones_like(x)*.25
    initial=torch.zeros((1,3,4,4),device=device)
    for method,intervals,nfe in [('euler',4,4),('heun',4,8)]:
        result,calls=flow_sample(Constant(),initial,method,intervals)
        assert calls==nfe and torch.allclose(result,torch.full_like(initial,.25))
    with torch.device('meta'):full=DiffusionUNet(128)
    assert sum(p.numel() for p in full.parameters())==18_477_315
    del full
    print('Controles: tiempo ruido→datos, campo constante, NFE y U-Net completa.',flush=True)


def train_model(name,network,train,model_kind,T,quick,device,output):
    attempts=2 if quick else int(os.environ.get('ORYON_UPDATES','10000'))
    if attempts<1:raise ValueError('ORYON_UPDATES debe ser positivo')
    micro=4 if quick else 8;accum=1 if quick else 4
    ema=copy.deepcopy(network).eval().requires_grad_(False)
    optimizer=torch.optim.AdamW(network.parameters(),lr=.0002)
    scaler=torch.amp.GradScaler('cuda',enabled=device.type=='cuda')
    loader=DataLoader(train,batch_size=micro,shuffle=True,drop_last=True,num_workers=0,
                      generator=torch.Generator().manual_seed(2313))
    batches=iter(loader);rng=torch.Generator(device=device).manual_seed(2314)
    bars=make_schedule('linear',T,'cpu')['bar'].numpy()
    bar_tensor=torch.as_tensor(bars,device=device,dtype=torch.float32)
    effective=skipped=0;history=[]
    for attempt in range(1,attempts+1):
        optimizer.zero_grad(set_to_none=True);average=0.
        for _ in range(accum):
            try:images,_=next(batches)
            except StopIteration:batches=iter(loader);images,_=next(batches)
            clean=images.to(device)*2-1
            if model_kind=='flow':
                t=torch.rand((len(clean),),device=device,generator=rng)
                noise=torch.randn(clean.shape,device=device,generator=rng)
                xt=(1-t[:,None,None,None])*noise+t[:,None,None,None]*clean
                target=clean-noise;time=t*1000;time_max=1000
            else:
                t=torch.randint(1,T+1,(len(clean),),device=device,generator=rng)
                noise=torch.randn(clean.shape,device=device,generator=rng)
                bar=bar_tensor[t,None,None,None]
                xt=bar.sqrt()*clean+(1-bar).sqrt()*noise
                target=noise;time=t;time_max=T
            with torch.autocast(device_type=device.type,dtype=torch.float16,enabled=device.type=='cuda'):
                predicted=network(xt,time,time_max)
                loss=F.mse_loss(predicted.float(),target.float())
            if not torch.isfinite(loss):raise FloatingPointError('Pérdida no finita')
            scaler.scale(loss/accum).backward();average+=loss.item()/accum
        scaler.unscale_(optimizer);torch.nn.utils.clip_grad_norm_(network.parameters(),1.)
        old=scaler.get_scale();scaler.step(optimizer);scaler.update()
        if scaler.get_scale()<old:skipped+=1
        else:
            effective+=1;decay=min(.9999,(1+effective)/(10+effective))
            with torch.no_grad():
                for avg,current in zip(ema.parameters(),network.parameters(),strict=True):avg.mul_(decay).add_(current,alpha=1-decay)
        if attempt in (1,attempts) or attempt%500==0:
            history.append({'attempt':attempt,'loss':average,'effective':effective,'skipped':skipped})
            print(f'{name}/{model_kind} intento {attempt}: pérdida={average:.6f}, efectivos={effective}, saltados={skipped}',flush=True)
    if effective==0:raise RuntimeError('Ningún paso efectivo')
    ckpt={'model':network.state_dict(),'ema':ema.state_dict(),'optimizer':optimizer.state_dict(),
          'scaler':scaler.state_dict(),'T':T,'kind':model_kind,'width':network.width,
          'effective':effective,'attempts':attempts,'history':history}
    path=output/f'{model_kind}.pt';torch.save(ckpt,path)
    loaded=torch.load(path,map_location='cpu',weights_only=True)
    assert torch.equal(loaded['ema']['output.weight'],ema.output.weight.cpu())
    del network,optimizer,scaler,ckpt,loaded,batches,loader,loss,xt,noise,predicted
    return ema,history,effective,skipped,path


def compare_one(name,root,quick,parquet,output,inception,device,previous_path,inception_hash):
    n_train,n_test=(64,8) if quick else (int(os.environ.get('ORYON_TRAIN_COUNT','4096')),
                                          int(os.environ.get('ORYON_EVAL_COUNT','128')))
    if not 8<=n_train<=50000 or not 2<=n_test<=1000:raise ValueError('Tamaños de muestra inválidos')
    train,test,selection=get_data(name,root,quick,parquet,n_train,n_test)
    folder=output/name;folder.mkdir(parents=True,exist_ok=True)
    width,T=(8,20) if quick else (128,1000)
    torch.manual_seed(2312)
    initial=DiffusionUNet(width).state_dict()
    prior_hash=None
    if name=='cifar' and previous_path:
        previous=torch.load(previous_path,map_location='cpu',weights_only=True)
        if previous['width']!=width or previous['T']!=T or previous['schedule']!='linear' or previous['parameterization']!='epsilon' or previous.get('zero_terminal',False):
            raise ValueError('El checkpoint l18 debe ser EMA ε/lineal con ancho y T compatibles')
        initial=previous['ema'];prior_hash=sha256(previous_path)
        print('Ambas ramas CIFAR parten de la misma EMA l18 previa; el entrenamiento anterior se contabiliza aparte.',flush=True)
    def new_network():
        net=DiffusionUNet(width);net.load_state_dict(initial);return net.to(device)
    flow,fh,fc,fs,flow_path=train_model(name,new_network(),train,'flow',T,quick,device,folder)
    flow=flow.cpu();torch.cuda.empty_cache() if device.type=='cuda' else None
    ddpm,dh,dc,ds,ddpm_path=train_model(name,new_network(),train,'diffusion',T,quick,device,folder)
    ddpm=ddpm.cpu();torch.cuda.empty_cache() if device.type=='cuda' else None
    real=torch.stack([test[i][0] for i in range(n_test)])
    reference=image_features(real,inception,device)
    bars=make_schedule('linear',T,'cpu')['bar'].numpy()
    cases=[];all_features={'reference':reference};budgets=[4,8] if quick else [10,20,50]
    for model_name,method in [('flow','euler'),('flow','heun'),('diffusion','ddpm'),
                              ('diffusion','ddim'),('diffusion','heun'),('diffusion','dpmpp2m')]:
        model=(flow if model_name=='flow' else ddpm).to(device).eval()
        for budget in budgets:
            intervals=max(2,budget//2) if method=='heun' else budget
            pieces=[];nfe=None;gen=torch.Generator(device=device).manual_seed(2315)
            for offset in range(0,n_test,4):
                size=min(4,n_test-offset)
                start=torch.randn((size,3,32,32),device=device,generator=gen)
                if model_name=='flow':out,calls=flow_sample(model,start,method,intervals)
                else:
                    noise=torch.Generator(device=device).manual_seed(2320+offset)
                    out,calls=generate(model,bars,'epsilon',grid(T,intervals),method,start,noise)
                if nfe is not None:assert nfe==calls
                nfe=calls;pieces.append(out.cpu())
            samples=torch.cat(pieces);outside=float(((samples < -1)|(samples > 1)).float().mean())
            fake=image_features((samples+1)/2,inception,device)
            value=fid(reference,fake);key=f'{model_name}-{method}-{budget}'
            all_features[key]=fake
            save_image(((samples[:8]+1)/2).clamp(0,1),folder/f'{key}.png',nrow=4)
            cases.append({'model':model_name,'sampler':method,'requested_budget':budget,
                          'intervals':intervals,'nfe_per_batch':nfe,'fid':value,'outside_fraction':outside})
            print(f'{name}/{key}: NFE={nfe}, FID={value:.4f}, fuera={outside:.3f}',flush=True)
        model.cpu()
        if device.type=='cuda':torch.cuda.empty_cache()
    np.savez_compressed(folder/'features.npz',**all_features)
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig,ax=plt.subplots()
    for model_name,method in [('flow','euler'),('flow','heun'),('diffusion','ddpm'),
                              ('diffusion','ddim'),('diffusion','heun'),('diffusion','dpmpp2m')]:
        rows=[r for r in cases if r['model']==model_name and r['sampler']==method]
        ax.plot([r['nfe_per_batch'] for r in rows],[r['fid'] for r in rows],'o-',label=f'{model_name}/{method}')
    ax.set(xlabel='Evaluaciones de red por lote',ylabel='FID Inception',title=f'{name}: {n_test} muestras por lado')
    ax.legend(fontsize='small');fig.tight_layout();fig.savefig(folder/'fid-vs-nfe.png',dpi=150);plt.close(fig)
    report={'dataset':name,'data_selection':selection,'quick':quick,'train_count':n_train,'test_count':n_test,
            'width':width,'T_ddpm':T,'alpha_bar_terminal':float(bars[-1]),
            'flow_attempts':2 if quick else int(os.environ.get('ORYON_UPDATES','10000')),
            'ddpm_attempts':2 if quick else int(os.environ.get('ORYON_UPDATES','10000')),
            'flow_effective':fc,'ddpm_effective':dc,'flow_skipped_amp':fs,'ddpm_skipped_amp':ds,
            'flow_history':fh,'ddpm_history':dh,'common_initialization_seed':2312,
            'data_seed':2313,'training_noise_seed':2314,'sample_seed':2315,'ddpm_noise_seed_base':2320,
            'prior_checkpoint_sha256':prior_hash,'flow_checkpoint_sha256':sha256(flow_path),
            'ddpm_checkpoint_sha256':sha256(ddpm_path),'cases':cases,
            'preprocess':'MNIST ampliado a 32 y replicado en RGB; CIFAR RGB nativo',
            'inception_sha256':inception_hash,
            'fid_protocol':'InceptionV3W clean-fid 0.1.35, RGB uint8, PIL bicúbico 299',
            'notice':'FID finito sesgado; calidad de MNIST en Inception no equivale a benchmark natural.'}
    (folder/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    del flow,ddpm,train,test,real
    if device.type=='cuda':torch.cuda.empty_cache()


def main():
    quick=os.environ.get('ORYON_QUICK')=='1'
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'dispositivo {device}; quick {quick}',flush=True)
    verify(device)
    name=os.environ.get('ORYON_DATASET','both')
    if name not in ('both','mnist','cifar'):raise ValueError('ORYON_DATASET debe ser both, mnist o cifar')
    root=os.environ.get('ORYON_DATA_ROOT','./data')
    parquet=os.environ.get('ORYON_CIFAR_PARQUET')
    output=Path(os.environ.get('ORYON_OUTPUT_DIR','./flow-comparison'));output.mkdir(parents=True,exist_ok=True)
    path=Path(os.environ['ORYON_INCEPTION_PT'])
    if path.name!='inception-2015-12-05.pt' or not path.is_file():raise ValueError('Ruta Inception inválida')
    inception=InceptionV3W(str(path.parent),download=False,resize_inside=False).to(device).eval()
    for dataset in (['mnist','cifar'] if name=='both' else [name]):
        compare_one(dataset,root,quick,parquet,output,inception,device,os.environ.get('ORYON_PREVIOUS_CKPT'),sha256(path))
    print('Mismas particiones y presupuestos por rama; FID reducido no demuestra una clasificación fiable.',flush=True)
    del inception
    if device.type=='cuda':torch.cuda.empty_cache()


if __name__=='__main__':main()



