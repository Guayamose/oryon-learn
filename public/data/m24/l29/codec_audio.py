"""EnCodec 24 kHz, truncamiento de niveles y mediciones de una señal mono.

Uso: python codec_audio.py --model RUTA_MODELO --wav ARCHIVO.wav --out DIRECTORIO
Modelo: facebook/encodec_24khz, revisión c1dbe2ae3f1de713481a3b3e7c47f357092ee040.
"""
import argparse,hashlib,json
from pathlib import Path
import numpy as np
import torch
from scipy.io import wavfile
from scipy.signal import resample_poly
from transformers import EncodecModel

def sha(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def main():
    p=argparse.ArgumentParser();p.add_argument('--model',required=True);p.add_argument('--wav',required=True);p.add_argument('--out',required=True)
    p.add_argument('--device',default='cpu');p.add_argument('--seconds',type=float,default=4.);args=p.parse_args()
    torch.set_num_threads(2);sr,wave=wavfile.read(args.wav)
    if sr!=22050 or wave.dtype!=np.int16 or wave.ndim!=1:raise ValueError('se espera WAV mono int16 a 22050 Hz')
    wave=resample_poly(wave.astype(np.float32)/32768,160,147);wave=wave[:min(len(wave),round(args.seconds*24000))].copy()
    if sha(Path(args.model)/'model.safetensors')!='37a7cb100f71a29e6c1d815aca8666a1d7ea8885ebe44c306c751a5103559d57':raise ValueError('pesos EnCodec distintos de la revisión fijada')
    model=EncodecModel.from_pretrained(args.model,local_files_only=True).to(args.device).eval()
    x=torch.tensor(wave,device=args.device)[None,None,:];out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
    def write(path,a):wavfile.write(path,24000,np.rint(np.clip(a,-1,1)*32767).astype(np.int16))
    write(out/'original.wav',wave);results={};all_residual={}
    with torch.no_grad():
        z=model.encoder(x);encoded=model.encode(x,bandwidth=6.0);codes=encoded.audio_codes
        assert codes.shape[2]==8
        residual=z.clone()
        for stage in range(1,9):
            q=model.quantizer.layers[stage-1].decode(codes[0,:,stage-1,:]);residual-=q
            all_residual[str(stage)]=float(residual.square().mean().sqrt())
            if stage in (1,2,4,8):
                y=model.decode(codes[:,:,:stage,:],encoded.audio_scales,last_frame_pad_length=encoded.last_frame_pad_length).audio_values[0,0,:len(wave)].cpu().numpy()
                if len(y)!=len(wave):raise ValueError('longitud de reconstrucción distinta')
                write(out/f'codec-{stage}.wav',y);mse=float(np.mean((y-wave)**2));power=float(np.mean(wave**2))
                results[str(stage)]={'mse':mse,'snr_db':float(10*np.log10(power/max(mse,1e-12))),
                    'latent_residual_rms':float(residual.square().mean().sqrt()),'nominal_bps':stage*75*10}
    report={'wav_sha256':sha(args.wav),'weights_sha256':sha(Path(args.model)/'model.safetensors'),
            'duration':len(wave)/24000,'results':results,'all_residual':all_residual,'one_codebook':'truncamiento manual, no modo oficial'}
    (out/'results.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8');print(json.dumps(report,indent=2),flush=True)

if __name__=='__main__':main()
