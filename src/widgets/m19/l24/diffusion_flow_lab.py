"""Equivalencia de DDIM y Euler, y entrenamiento CFM con tiempos diferentes."""
import copy, hashlib, io, json, math, os
from pathlib import Path
os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np
import torch
import torch.nn.functional as F
from torch import nn
from torch.utils.data import Dataset, DataLoader, Subset
from torchvision import datasets, transforms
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


def get_data(root,quick,parquet,n_train,n_test):
    if parquet:
        if not quick:raise ValueError('Parquet solo se admite en quick')
        train=ParquetCifar(parquet,'train',n_train);test=ParquetCifar(parquet,'test',n_test)
        return train,test,{'source':'parquet CIFAR-10','train':'primeras filas','test':'primeras filas',
                          'files':[{'name':Path(p).name,'sha256':sha256(p)} for p in train.files+test.files]}
    train=datasets.CIFAR10(root,train=True,download=True,transform=transforms.ToTensor())
    test=datasets.CIFAR10(root,train=False,download=True,transform=transforms.ToTensor())
    ids=torch.randperm(len(train),generator=torch.Generator().manual_seed(2410))[:n_train].tolist()
    return Subset(train,ids),Subset(test,range(n_test)),{'source':'torchvision CIFAR-10',
        'train':'subconjunto permutado con semilla 2410','test':'primeras filas'}


def continuous_coefficients(tau,bars):
    # τ crece de ruido a datos; interpolamos log ᾱ de la tabla discreta.
    T=len(bars)-1
    td=(1-tau)*T
    if torch.any(td<1) or torch.any(td>T):raise ValueError('τ fuera del rango VP positivo')
    lo=torch.floor(td).long().clamp(1,T-1);hi=lo+1
    frac=td-lo
    logbar=bars.log()
    L=(1-frac)*logbar[lo]+frac*logbar[hi]
    dL=-T*(logbar[hi]-logbar[lo])
    alpha=torch.exp(.5*L);sigma=torch.sqrt(-torch.expm1(L))
    dalpha=.5*alpha*dL;dsigma=-.5*torch.exp(L)*dL/sigma
    return td,alpha,sigma,dalpha,dsigma


def epsilon_to_velocity(xt,eps,alpha,sigma,dalpha,dsigma):
    a=alpha[:,None,None,None];s=sigma[:,None,None,None]
    clean=(xt-s*eps)/a
    return dalpha[:,None,None,None]*clean+dsigma[:,None,None,None]*eps


def time_samples(kind,count,T,generator,device,mu=0.,spread=1.):
    if kind=='uniform':u=torch.rand((count,),generator=generator,device=device)
    elif kind=='logit-normal':u=torch.sigmoid(mu+spread*torch.randn((count,),generator=generator,device=device))
    else:raise ValueError('Distribución temporal desconocida')
    # Evita redondear al extremo determinista cuando sigmoid se satura en float32.
    u=u.clamp(min=1e-7,max=1-1e-7)
    return u*((T-1)/T)


def fid(real,fake):
    a,b=np.asarray(real,np.float64),np.asarray(fake,np.float64)
    x,y=a-a.mean(0),b-b.mean(0)
    cross=np.linalg.svd(x@y.T,compute_uv=False).sum()/math.sqrt((len(x)-1)*(len(y)-1))
    value=np.square(a.mean(0)-b.mean(0)).sum()+(x*x).sum()/(len(x)-1)+(y*y).sum()/(len(y)-1)-2*cross
    if value < -1e-7:raise ValueError('FID negativo fuera de tolerancia')
    return max(float(value),0.)


def image_features(images,inception,device):
    resize=build_resizer('clean');out=[]
    with torch.inference_mode():
        for i in range(0,len(images),4):
            pixels=(images[i:i+4].clamp(0,1)*255).round().to(torch.uint8)
            arrays=pixels.permute(0,2,3,1).cpu().numpy()
            resized=np.stack([resize(a).transpose(2,0,1) for a in arrays])
            out.append(inception(torch.from_numpy(resized).to(device)).cpu().numpy())
    return np.concatenate(out)


def grid(T,n):
    if n<2 or n>T:raise ValueError('Cantidad de pasos inválida')
    ids=np.rint(np.linspace(T,1,n)).astype(int).tolist()
    if len(set(ids))!=n:raise ValueError('Tiempos duplicados')
    return ids+[0]


def ddim_step(x,eps,bt,bs):
    a,s=math.sqrt(bt),math.sqrt(1-bt)
    clean=(x-s*eps)/a
    return math.sqrt(bs)*clean+math.sqrt(1-bs)*eps


def euler_step(x,eps,bt,bs):
    a,s=math.sqrt(bt),math.sqrt(1-bt)
    next_a,next_s=math.sqrt(bs),math.sqrt(1-bs)
    r,next_r=s/a,next_s/next_a
    return next_a*(x/a+(next_r-r)*eps)


@torch.no_grad()
def sample(model,bars,initial,ids,method):
    x=initial.clone();T=len(bars)-1
    for t,s in zip(ids[:-1],ids[1:]):
        times=torch.full((len(x),),t,device=x.device,dtype=torch.long)
        eps=model(x,times,T)
        if method=='ddim':x=ddim_step(x,eps,bars[t],bars[s])
        elif method=='euler':x=euler_step(x,eps,bars[t],bars[s])
        else:raise ValueError('Sampler desconocido')
    if not torch.isfinite(x).all():raise FloatingPointError('La trayectoria dejó de ser finita')
    return x,len(ids)-1


def verify(device):
    T=20;bars=make_schedule('linear',T,'cpu')['bar']
    tau=torch.tensor([.123,.417,.781],dtype=torch.float64)
    td,a,s,da,ds=continuous_coefficients(tau,bars)
    h=1e-6
    _,ap,sp,_,_=continuous_coefficients(tau+h,bars)
    _,am,sm,_,_=continuous_coefficients(tau-h,bars)
    assert torch.allclose((ap-am)/(2*h),da,atol=1e-8,rtol=1e-6)
    assert torch.allclose((sp-sm)/(2*h),ds,atol=1e-8,rtol=1e-6)
    gen=torch.Generator(device=device).manual_seed(2401)
    x=torch.randn((3,3,4,4),device=device,generator=gen)
    e=torch.randn(x.shape,device=device,generator=gen)
    b=float(bars[10]);aa=math.sqrt(b);ss=math.sqrt(1-b)
    clean=(x-ss*e)/aa;v=aa*e-ss*clean;score=-e/ss
    assert torch.allclose(aa*x-ss*v,clean,atol=1e-6)
    assert torch.allclose(ss*x+aa*v,e,atol=1e-6)
    assert torch.allclose(-ss*score,e,atol=1e-6)
    direct=ddim_step(x,e,b,float(bars[4]));reparam=euler_step(x,e,b,float(bars[4]))
    assert torch.allclose(direct,reparam,atol=1e-6,rtol=1e-6)
    td,alpha,sigma,dalpha,dsigma=continuous_coefficients(tau,bars)
    tau_x=torch.randn((3,3,4,4),generator=gen,device=device)
    tau_e=torch.randn(tau_x.shape,generator=gen,device=device)
    alpha,sigma,dalpha,dsigma=[v.to(device,dtype=tau_x.dtype) for v in (alpha,sigma,dalpha,dsigma)]
    xt=alpha[:,None,None,None]*tau_x+sigma[:,None,None,None]*tau_e
    expected=dalpha[:,None,None,None]*tau_x+dsigma[:,None,None,None]*tau_e
    assert torch.allclose(epsilon_to_velocity(xt,tau_e,alpha,sigma,dalpha,dsigma),expected,atol=1e-6)
    with torch.device('meta'):full=DiffusionUNet(128)
    assert sum(p.numel() for p in full.parameters())==18_477_315
    print('Controles: derivadas α/σ por diferencias finitas, conversiones y paso DDIM/Euler.',flush=True)


def train_model(initial,bars,dataset,kind,device,quick,out,mu,spread):
    torch.manual_seed(2412)
    model=copy.deepcopy(initial).to(device).train()
    ema=copy.deepcopy(model).eval().requires_grad_(False)
    optimizer=torch.optim.AdamW(model.parameters(),lr=2e-4)
    scaler=torch.amp.GradScaler('cuda',enabled=device.type=='cuda')
    generator=torch.Generator(device=device).manual_seed(2414)
    noise_generator=torch.Generator(device=device).manual_seed(2416)
    loader=DataLoader(dataset,batch_size=4 if quick else 8,shuffle=True,
        generator=torch.Generator().manual_seed(2413),num_workers=0,drop_last=True)
    batches=iter(loader);updates=2 if quick else int(os.environ.get('ORYON_UPDATES','10000'))
    accumulation=1 if quick else 4
    completed=0;skipped=0;history=[];T=len(bars)-1
    for step in range(updates):
        optimizer.zero_grad(set_to_none=True);loss_sum=0.
        for _ in range(accumulation):
            try: clean,_=next(batches)
            except StopIteration:
                batches=iter(loader);clean,_=next(batches)
            clean=clean.to(device)*2-1
            tau=time_samples(kind,len(clean),T,generator,device,mu,spread)
            td,a,s,da,ds=continuous_coefficients(tau,bars)
            noise=torch.randn(clean.shape,generator=noise_generator,device=device)
            xt=a[:,None,None,None]*clean+s[:,None,None,None]*noise
            target=da[:,None,None,None]*clean+ds[:,None,None,None]*noise
            with torch.autocast(device_type=device.type,enabled=device.type=='cuda'):
                pred=model(xt,td,T)
                velocity=epsilon_to_velocity(xt,pred,a,s,da,ds)
                loss=F.mse_loss(velocity.float(),target.float())/accumulation
            if not torch.isfinite(loss):raise FloatingPointError('Pérdida no finita')
            scaler.scale(loss).backward();loss_sum+=float(loss.detach())
        old_scale=scaler.get_scale();scaler.step(optimizer);scaler.update()
        if scaler.get_scale()<old_scale:skipped+=1
        else:
            completed+=1
            decay=min(.9999,(1+completed)/(10+completed))
            with torch.no_grad():
                for avg,param in zip(ema.parameters(),model.parameters(),strict=True):
                    avg.lerp_(param,1-decay)
                for avg,param in zip(ema.buffers(),model.buffers(),strict=True):avg.copy_(param)
        if step==0 or (step+1)%max(1,updates//10)==0:
            history.append({'attempt':step+1,'loss':loss_sum,'effective_updates':completed,'skipped':skipped})
            print(f'{kind}: paso {step+1}/{updates}, pérdida {loss_sum:.5f}, saltados {skipped}',flush=True)
    result={'ema':{k:v.detach().cpu() for k,v in ema.state_dict().items()},
        'model':{k:v.detach().cpu() for k,v in model.state_dict().items()},'kind':kind,
        'attempts':updates,'effective_updates':completed,'skipped':skipped,'history':history,
        'seed_data':2413,'seed_times':2414,'seed_noise':2416,'logit_mu':mu,'logit_spread':spread}
    torch.save(result,out/f'{kind}.pt')
    del model,ema,optimizer,scaler,batches,loader
    if device.type=='cuda':torch.cuda.empty_cache()
    return result


def main():
    quick=os.environ.get('ORYON_QUICK','0')=='1'
    previous_path=Path(os.environ['ORYON_PREVIOUS_CKPT'])
    inception_path=Path(os.environ['ORYON_INCEPTION_PT'])
    if inception_path.name!='inception-2015-12-05.pt':
        raise ValueError('El extractor debe llamarse inception-2015-12-05.pt')
    out=Path(os.environ.get('ORYON_OUTPUT_DIR','oryon-l24'));out.mkdir(parents=True,exist_ok=True)
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    verify(device)
    previous=torch.load(previous_path,map_location='cpu',weights_only=True)
    if previous['parameterization']!='epsilon' or previous.get('zero_terminal',False):
        raise ValueError('Se necesita checkpoint épsilon de m19-l18 con SNR terminal positiva')
    T=int(previous['T']);width=int(previous['width'])
    schedule=make_schedule(previous['schedule'],T,device)
    bars=schedule['bar'].to(torch.float32)
    if bars[-1]<=0:raise ValueError('Alfa terminal cero: la conversión épsilon es singular')
    model=DiffusionUNet(width).cpu();model.load_state_dict(previous['ema']);model.eval()
    n_train=64 if quick else int(os.environ.get('ORYON_TRAIN_IMAGES','4096'))
    n_test=8 if quick else int(os.environ.get('ORYON_TEST_IMAGES','128'))
    if n_test<2:raise ValueError('FID necesita al menos dos muestras por conjunto')
    train,test,data_info=get_data(os.environ.get('ORYON_DATA_ROOT','./data'),quick,
        os.environ.get('ORYON_CIFAR_PARQUET'),n_train,n_test)
    mu=float(os.environ.get('ORYON_LOGIT_MEAN','0'));spread=float(os.environ.get('ORYON_LOGIT_STD','1'))
    if spread<=0:raise ValueError('La desviación logit-normal debe ser positiva')
    uniform=train_model(model,bars,train,'uniform',device,quick,out,mu,spread)
    logistic=train_model(model,bars,train,'logit-normal',device,quick,out,mu,spread)
    reference=torch.stack([test[i][0] for i in range(n_test)])
    inception=InceptionV3W(str(inception_path.parent),download=False,resize_inside=False).to(device).eval()
    real=image_features(reference,inception,device)
    feature_data={'real':real};rows=[]
    budgets=[4,8] if quick else [10,20,50]
    for label,state in [('previo',previous['ema']),('uniforme',uniform['ema']),('logit-normal',logistic['ema'])]:
        model.load_state_dict(state);model.to(device).eval()
        for nfe in budgets:
            if nfe>T:continue
            gen=torch.Generator(device=device).manual_seed(2415)
            ddim=[];euler=[]
            for start in range(0,n_test,4):
                count=min(4,n_test-start)
                noise=torch.randn((count,3,32,32),device=device,generator=gen)
                x1,c1=sample(model,bars,noise,grid(T,nfe),'ddim')
                x2,c2=sample(model,bars,noise,grid(T,nfe),'euler')
                assert c1==c2==nfe
                ddim.append(x1.cpu());euler.append(x2.cpu())
            d=torch.cat(ddim);e=torch.cat(euler)
            err=float((d-e).abs().max());clipped=float(((d<-1)|(d>1)).float().mean())
            features=image_features((d+1)/2,inception,device)
            features_euler=image_features((e+1)/2,inception,device)
            feature_data[f'{label}_{nfe}_ddim']=features
            feature_data[f'{label}_{nfe}_euler']=features_euler
            row={'model':label,'nfe':nfe,'fid_ddim':fid(real,features),
                 'fid_euler':fid(real,features_euler),'trajectory_max_abs_error':err,
                 'fraction_clipped':clipped}
            rows.append(row)
            save_image(((d[:8]+1)/2).clamp(0,1),out/f'{label}-{nfe}.png',nrow=4)
            print(json.dumps(row,ensure_ascii=False),flush=True)
        model.cpu()
        if device.type=='cuda':torch.cuda.empty_cache()
    np.savez_compressed(out/'features.npz',**feature_data)
    report={'quick':quick,'checkpoint_sha256':sha256(previous_path),'inception_sha256':sha256(inception_path),
        'checkpoint':{'width':width,'T':T,'schedule':previous['schedule'],
            'effective_updates':previous.get('effective_updates'),'terminal_alpha_bar':float(bars[-1])},
        'data':data_info,'train_count':n_train,'test_count':n_test,'logit_mu':mu,'logit_spread':spread,
        'tau_interval':[0.,(T-1)/T],'seed_data':2413,'seed_times':2414,'seed_noise':2416,'seed_sample':2415,
        'uniform_history':uniform['history'],'logit_normal_history':logistic['history'],
        'uniform_skipped':uniform['skipped'],'logit_normal_skipped':logistic['skipped'],
        'fid_protocol':'clean-fid InceptionV3W, RGB uint8, PIL float bicúbico 299',
        'evaluation':'mismo ruido inicial en todos los brazos; muestras de test distintas de entrenamiento',
        'results':rows}
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    import matplotlib.pyplot as plt
    fig,ax=plt.subplots(figsize=(6,4))
    for label in ('previo','uniforme','logit-normal'):
        selected=[r for r in rows if r['model']==label]
        ax.plot([r['nfe'] for r in selected],[r['fid_ddim'] for r in selected],marker='o',label=label)
    ax.set(xlabel='Evaluaciones de red (NFE)',ylabel='FID Inception',title=f'FID de {n_test} muestras; sesgo elevado')
    ax.legend();fig.tight_layout();fig.savefig(out/'fid-nfe.png',dpi=140);plt.close(fig)
    del inception,model
    if device.type=='cuda':torch.cuda.empty_cache()
    print('Informe guardado en',out/'report.json',flush=True)


if __name__=='__main__':main()



