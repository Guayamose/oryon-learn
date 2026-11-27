"""Manifiesto combinado de síntesis y voz natural para Whisper a 16 kHz."""
import argparse,hashlib,json,os
from pathlib import Path
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

def sha(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def main():
    p=argparse.ArgumentParser();p.add_argument('--generated',required=True);p.add_argument('--data',required=True);p.add_argument('--out',required=True);args=p.parse_args()
    source=Path(args.generated).resolve();root=Path(args.data).resolve();out=Path(args.out).resolve();out.mkdir(parents=True,exist_ok=True)
    rows=[json.loads(x) for x in (source/'manifest.jsonl').read_text(encoding='utf8').splitlines() if x.strip()]
    ids=json.loads((root/'subset-manifest.json').read_text(encoding='utf8'))['test'];merged=[]
    for row in rows:
        path=source/row['audio']
        if row['id'] not in ids or sha(path)!=row['sha256']:raise ValueError('muestra generada o partición distinta')
        item=dict(row);item['audio']=os.path.relpath(path,out);item['condition']='F5-TTS v1';merged.append(item)
    for row in rows:
        original=root/'subset'/f"{row['id']}.wav";rate,wave=wavfile.read(original)
        if rate!=22050 or wave.dtype!=np.int16 or wave.ndim!=1:raise ValueError('se requiere LJSpeech mono int16 a 22050 Hz')
        wave=resample_poly(wave.astype(np.float32)/32768.,320,441)
        name=f"natural-{row['id']}.wav";wavfile.write(out/name,16000,np.rint(np.clip(wave,-1,1)*32767).astype(np.int16))
        merged.append({'id':row['id'],'audio':name,'reference':row['reference'],'language':'english','condition':'natural LJSpeech',
            'sha256':sha(out/name),'original_sha256':sha(original),'resampling':'scipy.signal.resample_poly 320/441, PCM16'})
    if not rows:raise ValueError('manifiesto vacío')
    (out/'manifest.jsonl').write_text(''.join(json.dumps(row,ensure_ascii=False)+'\n' for row in merged),encoding='utf8')
    print('WAV generados y naturales',len(rows),len(rows))

if __name__=='__main__':main()
