"""Espectros medidos de 64 imágenes CIFAR y ruido normal reproducible.

Uso: ORYON_CIFAR_PARQUET=<directorio parquet> python export_radial.py
"""
import hashlib
import io
import json
import os
from pathlib import Path
import numpy as np
import pyarrow.parquet as pq
from PIL import Image

path=Path(os.environ['ORYON_CIFAR_PARQUET'])/'test-00000-of-00001.parquet'
batch=next(pq.ParquetFile(path).iter_batches(batch_size=64,columns=['img'])).to_pylist()
images=[]
for row in batch:
    with Image.open(io.BytesIO(row['img']['bytes'])) as im:
        a=np.asarray(im.convert('RGB'),dtype=np.float64)/255
        images.append(a@np.array([.299,.587,.114]))
x=np.stack(images);r=np.random.default_rng(2701);eps=r.normal(size=x.shape)
# Quitar la media de cada imagen solo elimina DC y hace explícita la convención.
x0=x-x.mean(axis=(1,2),keepdims=True);e0=eps-eps.mean(axis=(1,2),keepdims=True)
fx=np.fft.fft2(x0,axes=(1,2),norm='ortho');fe=np.fft.fft2(e0,axes=(1,2),norm='ortho')
u=np.fft.fftfreq(32)*32;radius=np.hypot(u[:,None],u[None,:]);bins=[]
for k in range(1,16):
    mask=(radius>=k-.5)&(radius<k+.5)
    bins.append({'k':k,'freq':k/32,'modes':int(mask.sum()),
                 'signal':float(np.mean((abs(fx)**2)[:,mask])),
                 'noise':float(np.mean((abs(fe)**2)[:,mask])),
                 'cross':float(np.mean((fx*np.conj(fe)).real[:,mask]))})
h=hashlib.sha256()
with path.open('rb') as f:
    for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
digest=h.hexdigest()
payload={'dataset':'CIFAR-10 test, primeras 64 imágenes','test_parquet_sha256':digest,'count':len(x),'seed':2701,
         'resolution':[32,32],'gray':'0,299 R + 0,587 G + 0,114 B, RGB original sRGB en [0,1]',
         'fft':'FFT 2D ortonormal; media por imagen eliminada, DC excluido; medias de potencia por modo y por imagen',
         'radial':'anillos de radio k−0,5 a k+0,5 en unidades de ciclos por imagen, k=1...15',
         'image0':x[0].reshape(-1).tolist(),'noise0':eps[0].reshape(-1).tolist(),'bins':bins}
Path('src/widgets/m19/l27/radial-spectrum.json').write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Espectro radial exportado:',len(bins),'anillos;',len(x),'imágenes')
