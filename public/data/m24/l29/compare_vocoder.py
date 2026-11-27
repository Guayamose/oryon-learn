"""Compara tres reconstrucciones desde el mismo mel reservado, sin selección por calidad."""
import argparse,json
from pathlib import Path
import numpy as np
from scipy.io import wavfile
import torch,torchaudio
from vocoder_lab import Generator,Mel,SR,HOP,NFFT,load_wave,sha

if not hasattr(torchaudio,'list_audio_backends'):torchaudio.list_audio_backends=lambda:[]
from hyperpyyaml import load_hyperpyyaml

def main():
    p=argparse.ArgumentParser();p.add_argument('--data',required=True);p.add_argument('--checkpoint',required=True)
    p.add_argument('--pretrained',required=True);p.add_argument('--out',required=True);p.add_argument('--count',type=int,default=50)
    p.add_argument('--device',default='cuda');args=p.parse_args();torch.set_num_threads(2);torch.manual_seed(2929)
    root=Path(args.data);manifest=json.loads((root/'subset-manifest.json').read_text(encoding='utf8'));ids=manifest['test'][:args.count]
    if len(ids)!=args.count or not ids:raise ValueError('cantidad inválida')
    out=Path(args.out);out.mkdir(parents=True,exist_ok=True);device=args.device
    if sha(Path(args.pretrained)/'generator.ckpt')!='1a389f24ffdc3769e0b9c0331f9d803ad0b78185e0da4f2d094e29eedbc11640':raise ValueError('pesos HiFi-GAN distintos de la revisión fijada')
    mel=Mel().to(device);g=Generator().to(device).eval();state=torch.load(args.checkpoint,map_location=device,weights_only=False);g.load_state_dict(state['g'])
    with (Path(args.pretrained)/'hyperparams.yaml').open(encoding='utf8') as f:hp=load_hyperpyyaml(f)
    pre=hp['generator'].to(device).eval();pre.load_state_dict(torch.load(Path(args.pretrained)/'generator.ckpt',map_location=device,weights_only=True));pre.remove_weight_norm()
    protocol={'checkpoint_sha256':sha(args.checkpoint),'pretrained_sha256':sha(Path(args.pretrained)/'generator.ckpt'),
        'data_manifest_sha256':sha(root/'subset-manifest.json'),'code_sha256':sha(__file__),
        'steps':state['step'],'ids':ids,'griffin_lim_iterations':32,'seed_rule':'5000+i'}
    meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('protocolo distinto')
    if not meta.exists():meta.write_text(json.dumps(protocol,ensure_ascii=False,indent=2),encoding='utf8')
    inverse=torch.linalg.pinv(mel.transform.mel_scale.fb.T);rows=[]
    for i,key in enumerate(ids):
        saved=out/f'sample-{i:04d}.json'
        if saved.exists():
            row=json.loads(saved.read_text(encoding='utf8'))
            if row['id']!=key:raise ValueError('muestra guardada distinta')
            if i==0 and not all((out/f'{name}.wav').is_file() for name in ('original','gan','hifigan','griffin_lim')):raise ValueError('faltan audios de muestra')
            rows.append(row);continue
        y=load_wave(root,key);n=len(y);wave=torch.tensor(y,device=device)[None,:]
        with torch.no_grad():
            target=mel(wave);trained=g(target)[0,0,:n]
            # SpeechBrain inference añade cinco tramas antes y después, no las retira.
            # Compensar exactamente el relleno inicial para alinear con el audio.
            raw=pre.inference(target)[0,0];offset=pre.inference_padding*HOP;reference=raw[offset:offset+n]
            magnitude=torch.clamp(inverse@target[0].exp(),min=1e-8)[None,:,:]
            torch.manual_seed(5000+i)
            gl=torchaudio.transforms.GriffinLim(n_fft=NFFT,win_length=NFFT,hop_length=HOP,power=1.,n_iter=32,length=n).to(device)(magnitude)[0]
            row={'id':key}
            for name,est in [('gan',trained),('hifigan',reference),('griffin_lim',gl)]:
                if len(est)!=n or not torch.isfinite(est).all():raise ValueError('longitud o señal inválida')
                row[name]={'mel_l1':float((mel(est[None,:])-target).abs().mean()),
                    'wave_snr_db':float(10*torch.log10(wave.square().mean()/((est-wave[0]).square().mean().clamp_min(1e-12))))}
                if i==0:wavfile.write(out/f'{name}.wav',SR,np.rint(np.clip(est.cpu().numpy(),-1,1)*32767).astype(np.int16))
            if i==0:wavfile.write(out/'original.wav',SR,np.rint(np.clip(y,-1,1)*32767).astype(np.int16))
            temp=saved.with_suffix('.tmp');temp.write_text(json.dumps(row,ensure_ascii=False,indent=2),encoding='utf8');temp.replace(saved)
            rows.append(row)
        print('comparados',i+1,'/',len(ids),flush=True)
    summary={name:{metric:float(np.mean([r[name][metric] for r in rows])) for metric in ('mel_l1','wave_snr_db')} for name in ('gan','hifigan','griffin_lim')}
    result={'checkpoint_sha256':sha(args.checkpoint),'pretrained_sha256':sha(Path(args.pretrained)/'generator.ckpt'),
        'data_manifest_sha256':sha(root/'subset-manifest.json'),'steps':state['step'],'count':len(rows),
        'griffin_lim':'32 iteraciones, pseudoinversa mel truncada a no negativa, fase aleatoria semilla 5000+i',
        'mel':'magnitud, 80 bandas Slaney, 22.05kHz, FFT 1024, salto 256, log, fmax 8kHz',
        'hifigan':'infer con cinco tramas de relleno por lado, se retiran 1280 muestras iniciales',
        'summary':summary,'rows':rows}
    (out/'results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8');print(json.dumps(summary,indent=2),flush=True)

if __name__=='__main__':main()
