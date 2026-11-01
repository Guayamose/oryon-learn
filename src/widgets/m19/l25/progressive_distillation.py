"""Destilación progresiva de una EMA de difusión CIFAR con evaluación reproducible."""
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


def make_grid(T,steps):
    if steps<1 or steps>T or steps&(steps-1):
        raise ValueError('El número de pasos debe ser potencia de dos y no superar T')
    ids=np.rint(np.linspace(T,0,steps+1)).astype(int).tolist()
    if len(set(ids))!=len(ids):raise ValueError('La malla tiene niveles repetidos')
    return ids


def ddim_step(x,eps,bt,bs):
    a,s=bt.sqrt(),(1-bt).sqrt()
    an,sn=bs.sqrt(),(1-bs).sqrt()
    while a.ndim<x.ndim:a=a.unsqueeze(-1);s=s.unsqueeze(-1);an=an.unsqueeze(-1);sn=sn.unsqueeze(-1)
    clean=(x-s*eps)/a
    return an*clean+sn*eps


@torch.no_grad()
def sample(model,bars,noise,ids):
    x=noise.clone();T=len(bars)-1
    for t,s in zip(ids[:-1],ids[1:]):
        times=torch.full((len(x),),t,device=x.device,dtype=torch.long)
        x=ddim_step(x,model(x,times,T),bars[t],bars[s])
    if not torch.isfinite(x).all():raise FloatingPointError('Muestreo no finito')
    return x


def precision_recall(real,fake,k=3):
    a,b=np.asarray(real,np.float64),np.asarray(fake,np.float64)
    if min(len(a),len(b))<=k:raise ValueError('Se necesitan más de k muestras')
    def distance(x,y):
        return np.maximum((x*x).sum(1)[:,None]+(y*y).sum(1)[None,:]-2*x@y.T,0.)
    aa=distance(a,a);bb=distance(b,b);ab=distance(a,b)
    np.fill_diagonal(aa,np.inf);np.fill_diagonal(bb,np.inf)
    ar=np.partition(aa,k-1,axis=1)[:,k-1];br=np.partition(bb,k-1,axis=1)[:,k-1]
    return float(np.mean((ab<=ar[:,None]).any(axis=0))),float(np.mean((ab<=br[None,:]).any(axis=1)))


def verify(device):
    bars=make_schedule('linear',20,device)['bar']
    gen=torch.Generator(device=device).manual_seed(2501)
    x=torch.randn((3,3,4,4),device=device,generator=gen)
    eps=torch.randn(x.shape,device=device,generator=gen)
    t,m,s=20,10,0
    y=ddim_step(ddim_step(x,eps,bars[t],bars[m]),eps,bars[m],bars[s])
    direct=ddim_step(x,eps,bars[t],bars[s])
    assert torch.allclose(y,direct,atol=1e-6,rtol=1e-6)
    a,b=np.array([[0.],[1.],[2.],[3.]]),np.array([[0.],[1.],[2.],[3.]])
    assert precision_recall(a,b,k=1)==(1.,1.)
    assert make_grid(20,8)[::2]==make_grid(20,4)
    with torch.device('meta'):full=DiffusionUNet(128)
    assert sum(p.numel() for p in full.parameters())==18_477_315
    print('Controles: dos pasos DDIM y un paso, mallas anidadas, precisión/cobertura y parámetros.',flush=True)


def distill_round(initial,bars,train,steps,device,quick,out,round_number):
    teacher=copy.deepcopy(initial).to(device).eval().requires_grad_(False)
    student=copy.deepcopy(initial).to(device).train().requires_grad_(True)
    ema=copy.deepcopy(student).eval().requires_grad_(False)
    optimizer=torch.optim.AdamW(student.parameters(),lr=2e-4)
    scaler=torch.amp.GradScaler('cuda',enabled=device.type=='cuda')
    data_gen=torch.Generator().manual_seed(2510+round_number)
    t_gen=torch.Generator(device=device).manual_seed(2520+round_number)
    noise_gen=torch.Generator(device=device).manual_seed(2530+round_number)
    loader=DataLoader(train,batch_size=4 if quick else 8,shuffle=True,generator=data_gen,num_workers=0,drop_last=True)
    batches=iter(loader);attempts=2 if quick else int(os.environ.get('ORYON_UPDATES','10000'))
    accumulation=1 if quick else 4;T=len(bars)-1;ids=torch.tensor(make_grid(T,steps),device=device)
    effective=skipped=teacher_evals=student_evals=0;history=[]
    for step in range(attempts):
        optimizer.zero_grad(set_to_none=True);loss_total=0.
        for _ in range(accumulation):
            try:clean,_=next(batches)
            except StopIteration:batches=iter(loader);clean,_=next(batches)
            clean=clean.to(device)*2-1;n=len(clean)
            index=2*torch.randint(steps//2,(n,),device=device,generator=t_gen)
            t,m,s=ids[index],ids[index+1],ids[index+2]
            noise=torch.randn(clean.shape,device=device,generator=noise_gen)
            a=bars[t].sqrt()[:,None,None,None];sigma=(1-bars[t]).sqrt()[:,None,None,None]
            xt=a*clean+sigma*noise
            with torch.no_grad():
                ymid=ddim_step(xt,teacher(xt,t,T),bars[t],bars[m])
                target=ddim_step(ymid,teacher(ymid,m,T),bars[m],bars[s])
            with torch.autocast(device_type=device.type,enabled=device.type=='cuda'):
                prediction=ddim_step(xt,student(xt,t,T),bars[t],bars[s])
                loss=F.mse_loss(prediction.float(),target.float())/accumulation
            if not torch.isfinite(loss):raise FloatingPointError('Pérdida no finita')
            scaler.scale(loss).backward();loss_total+=float(loss.detach())
            teacher_evals+=2*n;student_evals+=n
        old=scaler.get_scale();scaler.step(optimizer);scaler.update()
        if scaler.get_scale()<old:skipped+=1
        else:
            effective+=1;decay=min(.9999,(1+effective)/(10+effective))
            with torch.no_grad():
                for avg,param in zip(ema.parameters(),student.parameters(),strict=True):avg.lerp_(param,1-decay)
                for avg,param in zip(ema.buffers(),student.buffers(),strict=True):avg.copy_(param)
        if step==0 or (step+1)%max(1,attempts//10)==0:
            history.append({'attempt':step+1,'loss':loss_total,'effective_updates':effective,'skipped':skipped})
            print(f'Ronda {round_number}, {steps}→{steps//2}, paso {step+1}/{attempts}, pérdida {loss_total:.6f}',flush=True)
    checkpoint={'ema':{k:v.detach().cpu() for k,v in ema.state_dict().items()},
        'model':{k:v.detach().cpu() for k,v in student.state_dict().items()},'teacher_steps':steps,
        'student_steps':steps//2,'history':history,'attempts':attempts,'effective_updates':effective,'skipped':skipped,
        'teacher_forward_images':teacher_evals,'student_forward_images':student_evals,
        'student_backward_images':student_evals,'data_seed':2510+round_number,
        'time_seed':2520+round_number,'noise_seed':2530+round_number}
    torch.save(checkpoint,out/f'round-{round_number}.pt')
    del teacher,student,ema,optimizer,scaler,batches,loader
    if device.type=='cuda':torch.cuda.empty_cache()
    return checkpoint


def main():
    quick=os.environ.get('ORYON_QUICK','0')=='1'
    ckpt_path=Path(os.environ['ORYON_PREVIOUS_CKPT'])
    inception_path=Path(os.environ['ORYON_INCEPTION_PT'])
    if inception_path.name!='inception-2015-12-05.pt':raise ValueError('Nombre de extractor inesperado')
    out=Path(os.environ.get('ORYON_OUTPUT_DIR','oryon-l25'));out.mkdir(parents=True,exist_ok=True)
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu');verify(device)
    prior=torch.load(ckpt_path,map_location='cpu',weights_only=True)
    if prior['parameterization']!='epsilon' or prior.get('zero_terminal',False):
        raise ValueError('Hace falta EMA épsilon de m19-l18 con SNR terminal positiva')
    T=int(prior['T']);width=int(prior['width']);bars=make_schedule(prior['schedule'],T,device)['bar'].float()
    if bars[-1]<=0:raise ValueError('La conversión de ruido requiere alfa terminal positiva')
    start=8 if quick else int(os.environ.get('ORYON_INITIAL_STEPS','256'));make_grid(T,start)
    n_train=64 if quick else int(os.environ.get('ORYON_TRAIN_IMAGES','4096'))
    n_test=8 if quick else int(os.environ.get('ORYON_TEST_IMAGES','128'))
    if n_test<4:raise ValueError('Precisión/cobertura k=3 requieren al menos 4 ejemplos')
    train,test,data=get_data(os.environ.get('ORYON_DATA_ROOT','./data'),quick,
        os.environ.get('ORYON_CIFAR_PARQUET'),n_train,n_test)
    model=DiffusionUNet(width).cpu();model.load_state_dict(prior['ema']);model.eval()
    snapshots=[{'round':0,'steps':start,'state':prior['ema'],'training':None}]
    steps=start;number=0
    while steps>1:
        number+=1;result=distill_round(model,bars,train,steps,device,quick,out,number)
        snapshots.append({'round':number,'steps':steps//2,'state':result['ema'],
            'training':{key:value for key,value in result.items() if key not in ('ema','model')}})
        model.load_state_dict(result['ema']);steps//=2
        del result
    reference=torch.stack([test[i][0] for i in range(n_test)])
    inception=InceptionV3W(str(inception_path.parent),download=False,resize_inside=False).to(device).eval()
    real=image_features(reference,inception,device);features={'reference':real};rows=[]
    for snap in snapshots:
        model.load_state_dict(snap['state']);model.to(device).eval()
        generator=torch.Generator(device=device).manual_seed(2540);outputs=[]
        for start_i in range(0,n_test,4):
            n=min(4,n_test-start_i)
            noise=torch.randn((n,3,32,32),device=device,generator=generator)
            outputs.append(sample(model,bars,noise,make_grid(T,snap['steps'])).cpu())
        generated=torch.cat(outputs);clip=float(((generated<-1)|(generated>1)).float().mean())
        feature=image_features((generated+1)/2,inception,device);features[f'round_{snap["round"]}']=feature
        precision,recall=precision_recall(real,feature,3)
        image_name=f'round-{snap["round"]}.png'
        save_image(((generated[:8]+1)/2).clamp(0,1),out/image_name,nrow=4)
        row={'round':snap['round'],'nfe':snap['steps'],'fid':fid(real,feature),
             'precision_k3':precision,'recall_k3':recall,'fraction_clipped':clip,
             'image':image_name,'training':snap['training']}
        rows.append(row);print(json.dumps(row,ensure_ascii=False),flush=True)
        model.cpu()
        if device.type=='cuda':torch.cuda.empty_cache()
    np.savez_compressed(out/'features.npz',**features)
    report={'quick':quick,'teacher_sha256':sha256(ckpt_path),'inception_sha256':sha256(inception_path),
        'teacher':{'width':width,'T':T,'schedule':prior['schedule'],'parameterization':'epsilon',
            'effective_updates':prior.get('effective_updates'),'terminal_alpha_bar':float(bars[-1])},
        'data':data,'train_count':n_train,'test_count':n_test,'sample_seed':2540,
        'fid_protocol':'clean-fid InceptionV3W, RGB uint8, PIL float bicúbico 299',
        'diversity_protocol':'precisión y cobertura con bolas 3 vecinos en características Inception',
        'cost_note':'número de ejemplos en forward maestro, forward alumno y backward alumno; no son FLOPs ni tiempo',
        'rounds':rows}
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    import matplotlib.pyplot as plt
    fig,ax=plt.subplots(figsize=(6,4));ax.plot([r['nfe'] for r in rows],[r['fid'] for r in rows],marker='o')
    ax.set(xscale='log',xlabel='Evaluaciones de red por imagen',ylabel='FID Inception',
           title=f'FID con {n_test} imágenes: sesgo elevado');fig.tight_layout()
    fig.savefig(out/'fid-nfe.png',dpi=140);plt.close(fig)
    del inception,model
    if device.type=='cuda':torch.cuda.empty_cache()
    print('Informe:',out/'report.json',flush=True)


if __name__=='__main__':main()


