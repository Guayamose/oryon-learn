"""Cuantización residual multiescala didáctica sobre dígitos reales 8×8."""
import numpy as np

# Imágenes 0 y 1 de sklearn.datasets.load_digits(), intensidades enteras 0..16.
DIGITS=np.array([
 [[0,0,5,13,9,1,0,0],[0,0,13,15,10,15,5,0],[0,3,15,2,0,11,8,0],
  [0,4,12,0,0,8,8,0],[0,5,8,0,0,9,8,0],[0,4,11,0,1,12,7,0],
  [0,2,14,5,10,12,0,0],[0,0,6,13,10,0,0,0]],
 [[0,0,0,12,13,5,0,0],[0,0,0,11,16,9,0,0],[0,0,3,15,16,6,0,0],
  [0,7,15,16,16,2,0,0],[0,0,1,16,16,3,0,0],[0,0,1,16,16,6,0,0],
  [0,0,1,16,16,6,0,0],[0,0,0,11,16,10,0,0]]],dtype=float)/16
SIDES=(1,2,4,8)
CODEBOOK=np.array([-1.,-.5,-.25,-.125,0.,.125,.25,.5,1.])

def upsample(code_map):
    side=code_map.shape[0]
    if code_map.shape!=(side,side) or 8%side:raise ValueError('Escala incompatible')
    return np.repeat(np.repeat(code_map,8//side,axis=0),8//side,axis=1)

def encode(image):
    if image.shape!=(8,8):raise ValueError('Se requiere una imagen de 8×8')
    residual=image.copy();tokens=[];reconstructions=[]
    for side in SIDES:
        width=8//side
        low=residual.reshape(side,width,side,width).mean(axis=(1,3))
        idx=np.argmin(np.abs(low[:,:,None]-CODEBOOK),axis=2)
        contribution=upsample(CODEBOOK[idx])
        residual-=contribution
        tokens.append(idx)
        reconstructions.append(image-residual)
    return tokens,reconstructions

def decode(tokens):
    reconstruction=np.zeros((8,8));progress=[]
    for side,idx in zip(SIDES,tokens):
        if idx.shape!=(side,side) or np.any(idx<0) or np.any(idx>=len(CODEBOOK)):
            raise ValueError('Índices de escala inválidos')
        reconstruction+=upsample(CODEBOOK[idx])
        progress.append(reconstruction.copy())
    return progress

assert sum(s*s for s in SIDES)==85
assert sum(s*s for s in (1,2,3,4,5,6,8,10,13,16))==680
for number,image in enumerate(DIGITS):
    tokens,encoded=encode(image)
    decoded=decode(tokens)
    mse=np.array([np.mean((image-recon)**2) for recon in decoded])
    assert all(np.array_equal(a,b) for a,b in zip(encoded,decoded))
    assert np.all(np.diff(mse)<=1e-15)
    assert all(idx.shape==(s,s) for idx,s in zip(tokens,SIDES))
    print(f'Dígito índice {number}: tokens por escala {[s*s for s in SIDES]}, MSE acumulada',
          ' / '.join(f'{v:.8f}' for v in mse))
zero_tokens,zero=encode(np.zeros((8,8)))
assert all(np.all(frame==0) for frame in zero)
print('85 tokens; reconstrucción desde índices, residuo y caso nulo verificados. El ejemplo es escalar y no usa la VAE de VAR.')
