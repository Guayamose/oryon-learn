"""Vocoder GAN compacto, LJSpeech 1.1; uso: python vocoder_lab.py --help.

El manifiesto JSON recibe listas train/validation/test de identificadores y
los WAV viven en <data>/subset/<id>.wav. No descarga pesos ni crea divisiones.
"""
import argparse, hashlib, json, os, random, time
from pathlib import Path

import numpy as np
from scipy.io import wavfile
import torch
from torch import nn
import torch.nn.functional as F
import torchaudio

SR, HOP, NFFT, SEGMENT = 22050, 256, 1024, 4096

def sha(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

class Mel(nn.Module):
    def __init__(self):
        super().__init__()
        self.transform=torchaudio.transforms.MelSpectrogram(sample_rate=SR,n_fft=NFFT,win_length=NFFT,
            hop_length=HOP,n_mels=80,f_min=0.,f_max=8000.,power=1.,normalized=False,norm='slaney',mel_scale='slaney')
    def forward(self,x):return torch.log(self.transform(x).clamp_min(1e-5))

class ResBlock(nn.Module):
    def __init__(self,c):
        super().__init__();self.layers=nn.ModuleList([nn.Conv1d(c,c,3,padding=d,dilation=d) for d in (1,3,5)])
    def forward(self,x):
        for layer in self.layers:x=x+layer(F.leaky_relu(x,.1))
        return x

class Generator(nn.Module):
    def __init__(self):
        super().__init__();self.pre=nn.Conv1d(80,128,7,padding=3)
        channels=[128,64,32,16,8];factors=[8,8,2,2]
        self.up=nn.ModuleList([nn.ConvTranspose1d(channels[i],channels[i+1],2*s,stride=s,padding=s//2) for i,s in enumerate(factors)])
        self.res=nn.ModuleList([ResBlock(c) for c in channels[1:]]);self.post=nn.Conv1d(8,1,7,padding=3)
    def forward(self,mel):
        x=self.pre(mel)
        for up,res in zip(self.up,self.res):x=res(up(F.leaky_relu(x,.1)))
        return torch.tanh(self.post(F.leaky_relu(x,.1)))

class PeriodDiscriminator(nn.Module):
    def __init__(self,period):
        super().__init__();self.period=period;channels=[1,16,32,64,128]
        self.layers=nn.ModuleList([nn.Conv2d(channels[i],channels[i+1],(5,1),stride=(3,1),padding=(2,0)) for i in range(4)])
        self.out=nn.Conv2d(128,1,(3,1),padding=(1,0))
    def forward(self,wave):
        p=self.period;need=(-wave.shape[-1])%p
        if need:wave=F.pad(wave,(0,need),mode='reflect')
        x=wave.reshape(wave.shape[0],1,-1,p);features=[]
        for layer in self.layers:x=F.leaky_relu(layer(x),.1);features.append(x)
        return self.out(x),features

class Discriminators(nn.Module):
    def __init__(self):super().__init__();self.parts=nn.ModuleList([PeriodDiscriminator(p) for p in (2,3,5)])
    def forward(self,x):return [part(x) for part in self.parts]

def load_wave(root,key):
    sr,a=wavfile.read(root/'subset'/f'{key}.wav')
    if sr!=SR or a.dtype!=np.int16 or a.ndim!=1:raise ValueError('WAV debe ser mono int16 a 22050 Hz')
    return a.astype(np.float32)/32768.

def save_atomic(obj,path):
    path=Path(path);temp=path.with_suffix('.tmp');torch.save(obj,temp);os.replace(temp,path)

def main():
    p=argparse.ArgumentParser();p.add_argument('--data',required=True);p.add_argument('--output',required=True)
    p.add_argument('--steps',type=int,default=40000);p.add_argument('--batch',type=int,default=8)
    p.add_argument('--save-every',type=int,default=500);p.add_argument('--threads',type=int,default=2)
    args=p.parse_args();root=Path(args.data);out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    if args.steps<1 or args.batch<1 or args.save_every<1:raise ValueError('parámetros inválidos')
    if not torch.cuda.is_available():raise RuntimeError('El entrenamiento requiere CUDA')
    torch.set_num_threads(args.threads);torch.manual_seed(2929);random.seed(2929);np.random.seed(2929)
    manifest_path=root/'subset-manifest.json';data=json.loads(manifest_path.read_text(encoding='utf8'))
    if set(data['train'])&set(data['validation']) or set(data['train'])&set(data['test']) or set(data['validation'])&set(data['test']):raise ValueError('particiones solapadas')
    corpus=hashlib.sha256()
    for key in data['train']+data['validation']+data['test']:
        corpus.update((key+' '+sha(root/'subset'/f'{key}.wav')+'\n').encode('utf8'))
    protocol={'manifest_sha256':sha(manifest_path),'corpus_sha256':corpus.hexdigest(),'code_sha256':sha(__file__),'steps':args.steps,'batch':args.batch,
        'train':len(data['train']),'validation':len(data['validation']),'test':len(data['test']),'seed':2929,
        'sample_rate':SR,'segment':SEGMENT,'hop':HOP,'nfft':NFFT,'mel':'80, slaney, magnitud, log, fmax 8000, center',
        'generator':'128/64/32/16/8, factores 8/8/2/2','periods':[2,3,5],'lr':.0002,
        'torch':torch.__version__,'torchaudio':torchaudio.__version__,'gpu':torch.cuda.get_device_name()}
    meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('protocolo distinto')
    if not meta.exists():meta.write_text(json.dumps(protocol,indent=2,ensure_ascii=False),encoding='utf8')
    torch.cuda.reset_peak_memory_stats();device='cuda';g=Generator().to(device);d=Discriminators().to(device);mel=Mel().to(device)
    og=torch.optim.AdamW(g.parameters(),lr=.0002,betas=(.8,.99));od=torch.optim.AdamW(d.parameters(),lr=.0002,betas=(.8,.99))
    checkpoint=out/'checkpoint.pt';step=0;elapsed_before=0.
    if checkpoint.exists():
        c=torch.load(checkpoint,map_location=device,weights_only=False);g.load_state_dict(c['g']);d.load_state_dict(c['d'])
        og.load_state_dict(c['og']);od.load_state_dict(c['od']);step=c['step'];random.setstate(c['random'])
        np.random.set_state(c['numpy']);torch.set_rng_state(c['torch'].cpu());torch.cuda.set_rng_state_all([s.cpu() for s in c['cuda']]);elapsed_before=c.get('elapsed_training',0.)
    cache={key:load_wave(root,key) for key in data['train']}
    torch.cuda.synchronize();start=time.perf_counter()
    while step<args.steps:
        crops=[]
        for key in random.choices(data['train'],k=args.batch):
            a=cache[key]
            if len(a)<SEGMENT:a=np.pad(a,(0,SEGMENT-len(a)))
            pos=random.randrange(len(a)-SEGMENT+1);crops.append(a[pos:pos+SEGMENT])
        wave=torch.tensor(np.stack(crops),device=device);condition=mel(wave);fake=g(condition)[...,:SEGMENT]
        real_scores=d(wave[:,None,:]);fake_scores=d(fake.detach())
        loss_d=sum(((r[0]-1)**2).mean()+(f[0]**2).mean() for r,f in zip(real_scores,fake_scores))
        od.zero_grad(set_to_none=True);loss_d.backward();od.step()
        for param in d.parameters():param.requires_grad_(False)
        with torch.no_grad():real_scores=d(wave[:,None,:])
        fake_scores=d(fake)
        adversarial=sum(((f[0]-1)**2).mean() for f in fake_scores)
        feature=sum((a-b).abs().mean() for r,f in zip(real_scores,fake_scores) for a,b in zip(r[1],f[1]))
        mel_loss=(mel(fake[:,0,:])-condition).abs().mean();loss_g=adversarial+2*feature+45*mel_loss
        og.zero_grad(set_to_none=True);loss_g.backward();og.step()
        for param in d.parameters():param.requires_grad_(True)
        step+=1
        if step%100==0:
            torch.cuda.synchronize();print('paso',step,'G',float(loss_g.detach()),'D',float(loss_d.detach()),'mel',float(mel_loss.detach()),
                'segundos acumulados',elapsed_before+time.perf_counter()-start,'pico GPU asignado',torch.cuda.max_memory_allocated(),flush=True)
        if step%args.save_every==0 or step==args.steps or (out/'PAUSE').exists():
            torch.cuda.synchronize()
            save_atomic({'step':step,'g':g.state_dict(),'d':d.state_dict(),'og':og.state_dict(),'od':od.state_dict(),
                'elapsed_training':elapsed_before+time.perf_counter()-start,'gpu_peak_allocated':torch.cuda.max_memory_allocated(),
                'random':random.getstate(),'numpy':np.random.get_state(),'torch':torch.get_rng_state(),'cuda':torch.cuda.get_rng_state_all()},checkpoint)
            if (out/'PAUSE').exists():print('pausa',step,flush=True);return
    print('entrenamiento completo',step,flush=True)

if __name__=='__main__':main()
