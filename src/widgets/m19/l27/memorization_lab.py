"""Memorización, vecinos y FID de tres U-Net CIFAR-10 comparables."""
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


def get_data(root,parquet,n_train,n_test):
    if parquet:
        train=ParquetCifar(parquet,'train',n_train);test=ParquetCifar(parquet,'test',n_test)
        return train,test,{'source':'parquet CIFAR-10','train':'primeras filas','test':'primeras filas',
                          'files':[{'name':Path(p).name,'sha256':sha256(p)} for p in train.files+test.files]}
    train=datasets.CIFAR10(root,train=True,download=True,transform=transforms.ToTensor())
    test=datasets.CIFAR10(root,train=False,download=True,transform=transforms.ToTensor())
    return Subset(train,range(n_train)),Subset(test,range(n_test)),{'source':'torchvision CIFAR-10',
        'train':'primeras filas antes de permutación','test':'primeras filas'}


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


def materialize(dataset):
    images=torch.empty((len(dataset),3,32,32),dtype=torch.uint8)
    for i in range(len(dataset)):
        image,_=dataset[i]
        images[i]=(image*255).round().clamp(0,255).to(torch.uint8)
    return images


def extract_features(images,inception,device):
    output=None
    for start in range(0,len(images),128):
        features=image_features(images[start:start+128].float()/255,inception,device).astype(np.float32)
        if output is None:output=np.empty((len(images),features.shape[1]),dtype=np.float32)
        output[start:start+len(features)]=features
    return output


def nearest_two(query,reference,pixels=False,chunk=512):
    """Dos vecinos de train distintos; distancias en float64 y búsqueda por bloques."""
    if len(reference)<2:raise ValueError('Se necesitan al menos dos referencias')
    q=np.asarray(query,dtype=np.float64).reshape(len(query),-1)
    if pixels:q=q/255.
    best=np.full((len(q),2),np.inf);best_idx=np.full((len(q),2),-1,dtype=np.int64)
    qnorm=np.sum(q*q,axis=1)[:,None]
    for start in range(0,len(reference),chunk):
        r=np.asarray(reference[start:start+chunk],dtype=np.float64).reshape(-1,q.shape[1])
        if pixels:r=r/255.
        distances=np.maximum(qnorm+np.sum(r*r,axis=1)[None,:]-2*q@r.T,0.)
        if pixels:distances/=q.shape[1]
        distances=np.concatenate((best,distances),axis=1)
        indices=np.broadcast_to(np.arange(start,start+len(r)),(len(q),len(r)))
        indices=np.concatenate((best_idx,indices),axis=1)
        select=np.argpartition(distances,1,axis=1)[:,:2]
        selected=np.take_along_axis(distances,select,axis=1)
        ids=np.take_along_axis(indices,select,axis=1)
        order=np.argsort(selected,axis=1)
        best=np.take_along_axis(selected,order,axis=1)
        best_idx=np.take_along_axis(ids,order,axis=1)
    return np.sqrt(best),best_idx


def ratios(distances):
    valid=distances[:,1]>1e-12
    values=np.divide(distances[:,0],distances[:,1],out=np.zeros(len(distances)),where=valid)
    return values,valid


def verify():
    reference=np.array([[0.,0.],[3.,0.],[0.,4.],[3.,4.]])
    query=np.array([[.1,.2],[2.8,3.8]])
    distance,index=nearest_two(query,reference,chunk=2)
    exact=np.sqrt(((query[:,None]-reference[None])**2).sum(-1))
    assert np.allclose(distance,np.sort(exact,axis=1)[:,:2])
    assert np.allclose(np.take_along_axis(exact,index,axis=1),distance)
    dup=np.array([[0.,0.],[0.,0.],[1.,1.]])
    d,_=nearest_two(np.array([[0.,0.]]),dup)
    _,valid=ratios(d);assert not valid[0]
    with torch.device('meta'):model=DiffusionUNet(128)
    assert sum(p.numel() for p in model.parameters())==18_477_315
    print('Controles: vecinos por bloques frente a cálculo directo, duplicados y parámetros.',flush=True)


def train_model(images,indices,device,quick,out,size):
    torch.manual_seed(2701)
    width=8 if quick else 128;T=1000
    model=DiffusionUNet(width).to(device).train()
    ema=copy.deepcopy(model).eval().requires_grad_(False)
    optimizer=torch.optim.AdamW(model.parameters(),lr=2e-4)
    scaler=torch.amp.GradScaler('cuda',enabled=device.type=='cuda')
    source=torch.Generator().manual_seed(2702)
    noise=torch.Generator(device=device).manual_seed(2703)
    bars=make_schedule('linear',T,device)['bar'].float()
    attempts=int(os.environ.get('ORYON_QUICK_UPDATES','200')) if quick else int(os.environ.get('ORYON_UPDATES','10000'))
    microbatch=8;accumulation=1 if quick else 4;effective=skipped=0;history=[]
    for step in range(attempts):
        optimizer.zero_grad(set_to_none=True);loss_sum=0.
        for _ in range(accumulation):
            selected=torch.randint(len(indices),(microbatch,),generator=source)
            x=images[indices[selected]].to(device).float()/127.5-1
            t=torch.randint(1,T+1,(microbatch,),device=device,generator=noise)
            eps=torch.randn(x.shape,device=device,generator=noise)
            a=bars[t].sqrt()[:,None,None,None];s=(1-bars[t]).sqrt()[:,None,None,None]
            xt=a*x+s*eps
            with torch.autocast(device_type=device.type,enabled=device.type=='cuda'):
                loss=F.mse_loss(model(xt,t,T).float(),eps)/accumulation
            if not torch.isfinite(loss):raise FloatingPointError('Pérdida no finita')
            scaler.scale(loss).backward();loss_sum+=float(loss.detach())
        old=scaler.get_scale();scaler.step(optimizer);scaler.update()
        if scaler.get_scale()<old:skipped+=1
        else:
            effective+=1;decay=min(.9999,(1+effective)/(10+effective))
            with torch.no_grad():
                for a,b in zip(ema.parameters(),model.parameters(),strict=True):a.lerp_(b,1-decay)
                for a,b in zip(ema.buffers(),model.buffers(),strict=True):a.copy_(b)
        if step==0 or (step+1)%max(1,attempts//10)==0:
            history.append({'attempt':step+1,'loss':loss_sum,'effective_updates':effective,'skipped':skipped})
            print(f'train={size} paso {step+1}/{attempts}: MSE {loss_sum:.5f}',flush=True)
    checkpoint={'ema':{k:v.detach().cpu() for k,v in ema.state_dict().items()},
        'model':{k:v.detach().cpu() for k,v in model.state_dict().items()},
        'width':width,'T':T,'schedule':'linear','seed_init':2701,'seed_data':2702,'seed_noise':2703,
        'size':size,'attempts':attempts,'effective_updates':effective,'skipped':skipped,
        'microbatch':microbatch,'accumulation':accumulation,'history':history}
    torch.save(checkpoint,out/f'model-{size}.pt')
    del model,ema,optimizer,scaler
    if device.type=='cuda':torch.cuda.empty_cache()
    return checkpoint


@torch.no_grad()
def generate(ckpt,count,device,quick):
    model=DiffusionUNet(ckpt['width']).to(device).eval();model.load_state_dict(ckpt['ema'])
    T=ckpt['T'];bars=make_schedule('linear',T,device)['bar']
    nfe=int(os.environ.get('ORYON_QUICK_SAMPLE_STEPS','30')) if quick else int(os.environ.get('ORYON_SAMPLE_STEPS','50'))
    if not 1<=nfe<=T:raise ValueError('Número de pasos inválido')
    levels=np.rint(np.linspace(T,0,nfe+1)).astype(int).tolist()
    gen=torch.Generator(device=device).manual_seed(2704);output=[]
    for start in range(0,count,8):
        n=min(8,count-start);x=torch.randn((n,3,32,32),device=device,generator=gen)
        for t,s in zip(levels[:-1],levels[1:]):
            a,sigma=bars[t].sqrt(),(1-bars[t]).sqrt()
            eps=model(x,torch.full((n,),t,device=device,dtype=torch.long),T)
            clean=(x-sigma*eps)/a
            x=bars[s].sqrt()*clean+(1-bars[s]).sqrt()*eps
        if not torch.isfinite(x).all():raise FloatingPointError('Muestras no finitas')
        output.append(x.cpu())
    del model
    if device.type=='cuda':torch.cuda.empty_cache()
    return torch.cat(output),nfe,float(bars[-1])


def score_neighbors(sample_images,test_images,train_images,sample_features,test_features,train_features):
    result={}
    for space in ('pixel','inception'):
        if space=='pixel':
            q=sample_images.numpy();v=test_images.numpy();reference=train_images.numpy()
        else:q=sample_features;v=test_features;reference=train_features
        gen_dist,gen_index=nearest_two(q,reference,pixels=space=='pixel')
        test_dist,_=nearest_two(v,reference,pixels=space=='pixel')
        gen_ratio,gen_valid=ratios(gen_dist);test_ratio,test_valid=ratios(test_dist)
        threshold=float(np.quantile(test_ratio[test_valid],.05)) if np.any(test_valid) else None
        hits=(float(np.mean(gen_ratio[gen_valid]<threshold))
              if threshold is not None and np.any(gen_valid) else None)
        result[space]={'metric':'RMSE RGB [0,1]' if space=='pixel' else 'distancia euclídea de Inception',
            'test_ratio_p05':threshold,'candidate_fraction':hits,
            'generated_invalid_ratios':int((~gen_valid).sum()),'test_invalid_ratios':int((~test_valid).sum()),
            'test_distances':test_dist.tolist(),
            'test_ratios':[float(v) if valid else None for v,valid in zip(test_ratio,test_valid)],
            'distances':gen_dist,'indices':gen_index,'ratios':gen_ratio,'valid':gen_valid}
    return result


def main():
    quick=os.environ.get('ORYON_QUICK','0')=='1';verify()
    device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    inception_path=Path(os.environ['ORYON_INCEPTION_PT'])
    if inception_path.name!='inception-2015-12-05.pt':raise ValueError('Extractor inesperado')
    out=Path(os.environ.get('ORYON_OUTPUT_DIR','oryon-l27'));out.mkdir(parents=True,exist_ok=True)
    sizes=[16,64,256] if quick else [500,5000,50000]
    pool=sizes[-1];n_test=32 if quick else int(os.environ.get('ORYON_TEST_IMAGES','128'))
    n_eval=8 if quick else int(os.environ.get('ORYON_SAMPLE_IMAGES','128'))
    if min(n_test,n_eval)<2 or n_test>10000:raise ValueError('Tamaños de evaluación inválidos')
    train_ds,test_ds,data_info=get_data(os.environ.get('ORYON_DATA_ROOT','./data'),
        os.environ.get('ORYON_CIFAR_PARQUET'),pool,n_test)
    train_images=materialize(train_ds);test_images=materialize(test_ds)
    permutation=torch.randperm(pool,generator=torch.Generator().manual_seed(2700))
    inception=InceptionV3W(str(inception_path.parent),download=False,resize_inside=False).to(device).eval()
    train_features=extract_features(train_images,inception,device)
    test_features=extract_features(test_images,inception,device)
    feature_store={'train':train_features,'test':test_features}
    cases=[]
    for size in sizes:
        indices=permutation[:size];checkpoint=train_model(train_images,indices,device,quick,out,size)
        generated,nfe,terminal=generate(checkpoint,n_eval,device,quick)
        clipped_fraction=float(((generated<-1)|(generated>1)).float().mean())
        quantized=((generated+1)*127.5).round().clamp(0,255).to(torch.uint8)
        features=extract_features(quantized,inception,device)
        feature_store[f'generated_{size}']=features
        selected_images=train_images[indices];selected_features=train_features[indices.numpy()]
        neighbor=score_neighbors(quantized,test_images,selected_images,features,test_features,selected_features)
        case_dir=out/f'size-{size}';case_dir.mkdir(exist_ok=True)
        items=[]
        for i in range(min(8,n_eval)):
            sample=f'sample-{i}.png';save_image(quantized[i].float()/255,case_dir/sample)
            item={'sample':f'size-{size}/{sample}'}
            for space in ('pixel','inception'):
                info=neighbor[space];idx=int(info['indices'][i,0])
                name=f'neighbor-{space}-{i}.png'
                save_image(selected_images[idx].float()/255,case_dir/name)
                item[space]={'image':f'size-{size}/{name}','source_train_index':int(indices[idx]),
                    'd1':float(info['distances'][i,0]),'d2':float(info['distances'][i,1]),
                    'ratio':float(info['ratios'][i]) if info['valid'][i] else None}
            items.append(item)
        summary={}
        for space,info in neighbor.items():
            summary[space]={k:v for k,v in info.items() if k not in ('distances','indices','ratios','valid')}
            summary[space]['generated_ratios']=[float(r) if v else None for r,v in zip(info['ratios'],info['valid'])]
        cases.append({'train_count':size,'nfe':nfe,'terminal_alpha_bar':terminal,'fid':fid(test_features,features),
            'fraction_clipped':clipped_fraction,'training':{k:v for k,v in checkpoint.items() if k not in ('ema','model')},
            'subset_seed':2700,'subset_indices_sha256':hashlib.sha256(indices.numpy().tobytes()).hexdigest(),
            'neighbors':summary,'items':items})
        print('Datos',size,'FID',cases[-1]['fid'],'razones candidatas',
              {space:summary[space]['candidate_fraction'] for space in summary},flush=True)
        del checkpoint,generated,features,selected_images,selected_features,neighbor
    report={'quick':quick,'data':data_info,'inception_sha256':sha256(inception_path),
        'inception_protocol':'clean-fid InceptionV3W, uint8 RGB, bicúbico PIL 299',
        'test_count':n_test,'sample_count':n_eval,'sample_seed':2704,'sizes':sizes,
        'threshold_protocol':'Percentil 5 de razón d1/d2 del test al train del mismo caso; fracción bajo umbral son candidatos, no copias verificadas.',
        'warning':'FID y umbrales con muestras pequeñas son inestables; no prueban generalización ni extracción. Razones con d2=0 se excluyen.',
        'cases':cases}
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    np.savez_compressed(out/'features.npz',**feature_store)
    import matplotlib.pyplot as plt
    fig,axes=plt.subplots(1,2,figsize=(9,4))
    axes[0].plot(sizes,[c['fid'] for c in cases],marker='o');axes[0].set(xscale='log',xlabel='Imágenes de entrenamiento',ylabel='FID Inception')
    for space in ('pixel','inception'):
        vals=[c['neighbors'][space]['candidate_fraction'] for c in cases]
        axes[1].plot(sizes,vals,marker='o',label=space)
    axes[1].set(xscale='log',xlabel='Imágenes de entrenamiento',ylabel='Fracción candidata',ylim=(0,1));axes[1].legend()
    fig.suptitle('Muestras finitas; estos indicadores no demuestran una transición')
    fig.tight_layout();fig.savefig(out/'comparison.png',dpi=140);plt.close(fig)
    del inception,train_images,test_images,train_features,test_features
    if device.type=='cuda':torch.cuda.empty_cache()
    print('Informe:',out/'report.json',flush=True)


if __name__=='__main__':main()


