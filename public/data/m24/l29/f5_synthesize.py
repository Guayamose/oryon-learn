"""F5-TTS v1 con una referencia LJSpeech y frases test fijadas por longitud."""
import argparse,hashlib,json,time
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly
import torch
from f5_tts.model import DiT
from f5_tts.infer.utils_infer import infer_batch_process,load_model,load_vocoder

def sha(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def main():
    p=argparse.ArgumentParser();p.add_argument('--data',required=True);p.add_argument('--model',required=True)
    p.add_argument('--vocoder',required=True);p.add_argument('--out',required=True);p.add_argument('--count',type=int,default=10)
    p.add_argument('--device',default='cuda');args=p.parse_args();torch.set_num_threads(2)
    root=Path(args.data);meta=json.loads((root/'subset-manifest.json').read_text(encoding='utf8'))
    reference='LJ010-0255'
    if reference not in meta['validation']:raise ValueError('el audio de referencia no pertenece a validación')
    ids=[k for k in meta['test'] if 35<=len(meta['transcripts'][k])<=90][:args.count]
    if len(ids)!=args.count or reference in ids:raise ValueError('partición insuficiente')
    out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
    model_root=Path(args.model);vocab=model_root/'vocab.txt';weight=model_root/'model_1250000.safetensors'
    protocol={'reference':reference,'reference_text':meta['transcripts'][reference],'test_ids':ids,'seed_rule':'292900+i',
      'code_sha256':sha(__file__),'torch':torch.__version__,
      'f5_weights_sha256':sha(weight),'vocab_sha256':sha(vocab),'vocos_sha256':sha(Path(args.vocoder)/'pytorch_model.bin'),
      'data_manifest_sha256':sha(root/'subset-manifest.json'),'ode_steps':32,'cfg':2.0,'sway':-1.,'target_rms':.1,
      'selection':'primeros ejemplos test con transcripción de 35 a 90 caracteres; sin selección por calidad'}
    saved=out/'protocol.json'
    if saved.exists() and json.loads(saved.read_text(encoding='utf8'))!=protocol:raise ValueError('protocolo distinto')
    if not saved.exists():saved.write_text(json.dumps(protocol,ensure_ascii=False,indent=2),encoding='utf8')
    if args.device=='cuda':torch.cuda.reset_peak_memory_stats()
    cfg={'dim':1024,'depth':22,'heads':16,'ff_mult':2,'text_dim':512,'text_mask_padding':True,
         'qk_norm':None,'conv_layers':4,'pe_attn_head':None,'attn_backend':'torch','attn_mask_enabled':False,
         'checkpoint_activations':False}
    v=load_vocoder('vocos',is_local=True,local_path=args.vocoder,device=args.device)
    model=load_model(DiT,cfg,str(weight),vocab_file=str(vocab),device=args.device)
    sr,w=wavfile.read(root/'subset'/f'{reference}.wav')
    if sr!=22050 or w.dtype!=np.int16:raise ValueError('referencia incompatible')
    audio=torch.from_numpy(w.astype(np.float32)/32768)[None,:]
    lines=[]
    for i,key in enumerate(ids):
        file=out/f'{key}.wav';row=out/f'{key}.json';seed=292900+i
        if row.exists() and file.exists():
            r=json.loads(row.read_text(encoding='utf8'))
            if r['seed']!=seed or r['sha256']!=sha(file):raise ValueError('audio previo incompatible')
        else:
            torch.manual_seed(seed);torch.cuda.manual_seed_all(seed);start=time.perf_counter()
            y,rate,_=next(infer_batch_process((audio,sr),meta['transcripts'][reference],[meta['transcripts'][key]],model,v,
                progress=None,nfe_step=32,cfg_strength=2.,sway_sampling_coef=-1.,device=args.device))
            if args.device=='cuda':torch.cuda.synchronize()
            if rate!=24000 or y.ndim!=1 or not np.isfinite(y).all():raise ValueError('salida F5 inválida')
            y16=resample_poly(y,2,3);wavfile.write(file,16000,np.rint(np.clip(y16,-1,1)*32767).astype(np.int16))
            r={'id':key,'seed':seed,'seconds':time.perf_counter()-start,'duration':len(y16)/16000,'sha256':sha(file),
               'gpu_peak_allocated_bytes':torch.cuda.max_memory_allocated() if args.device=='cuda' else None,
               'gpu_peak_reserved_bytes':torch.cuda.max_memory_reserved() if args.device=='cuda' else None}
            row.write_text(json.dumps(r,indent=2),encoding='utf8')
        lines.append({'audio':file.name,'reference':meta['transcripts'][key],'language':'english','condition':'F5-TTS v1',**r})
        print('F5',i+1,'/',len(ids),key,'duración',r['duration'],'GPU pico asignado',r['gpu_peak_allocated_bytes'],flush=True)
    (out/'manifest.jsonl').write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in lines),encoding='utf8')

if __name__=='__main__':main()
