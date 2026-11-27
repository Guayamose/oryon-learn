"""Calcula las cuatro bandas usadas en el ejemplo RVQ y las codifica en base64."""
import argparse,base64,hashlib,zlib
from pathlib import Path
import numpy as np
from scipy.io import wavfile

def main():
    p=argparse.ArgumentParser();p.add_argument('--audio',required=True);p.add_argument('--out',required=True);args=p.parse_args()
    source=Path(args.audio);rate,wave=wavfile.read(source)
    if rate!=16000 or wave.dtype!=np.int16 or wave.ndim!=1:raise ValueError('se requiere WAV mono int16 a 16 kHz')
    x=wave.astype(np.float32)/32768.;features=[]
    for start in range(0,len(x)-400+1,160):
        power=abs(np.fft.rfft(x[start:start+400]*np.hanning(400)))**2
        features.append([np.log1p(np.mean(b)*100) for b in np.array_split(power,4)])
    features=np.asarray(features,dtype='<f4')
    encoded=base64.b64encode(zlib.compress(features.tobytes())).decode()
    Path(args.out).write_text(encoded,encoding='ascii')
    print('SHA-256 audio',hashlib.sha256(source.read_bytes()).hexdigest(),'forma',features.shape)

if __name__=='__main__':main()
