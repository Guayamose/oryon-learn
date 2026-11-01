"""Parches reversibles y bloque DiT pequeño con adaLN-Zero en NumPy."""
import numpy as np

rng = np.random.default_rng(2210)

def patchify(x, p):
    if x.ndim != 4 or p < 1:
        raise ValueError('Se espera un lote NCHW y un parche positivo')
    b, c, h, w = x.shape
    if h % p or w % p:
        raise ValueError('Las dimensiones espaciales deben dividirse entre p')
    return x.reshape(b,c,h//p,p,w//p,p).transpose(0,2,4,3,5,1).reshape(b,(h//p)*(w//p),p*p*c)

def unpatchify(tokens, p, h, w, c):
    b, n, d = tokens.shape
    if p < 1 or h % p or w % p or n != h//p*(w//p) or d != p*p*c:
        raise ValueError('Forma incompatible con el tamaño del latente')
    return tokens.reshape(b,h//p,w//p,p,p,c).transpose(0,5,1,3,2,4).reshape(b,c,h,w)

latent = rng.normal(size=(2,4,8,8))
for p in (1,2,4,8):
    tokens = patchify(latent,p)
    assert np.array_equal(unpatchify(tokens,p,8,8,4),latent)
    print(f'p={p}: {tokens.shape[1]} tokens de dimensión {tokens.shape[2]}, inversión exacta')

def layernorm(x):
    mu = x.mean(axis=-1,keepdims=True)
    return (x-mu)/np.sqrt(((x-mu)**2).mean(axis=-1,keepdims=True)+1e-5)

def attention(x, weights):
    q, k, v = (x @ a for a in weights[:3])
    logits = q @ k.swapaxes(-1,-2) / np.sqrt(x.shape[-1])
    logits -= logits.max(axis=-1,keepdims=True)
    prob = np.exp(logits); prob /= prob.sum(axis=-1,keepdims=True)
    return (prob @ v) @ weights[3]

def mlp(x, weights):
    return np.tanh(x @ weights[0]) @ weights[1]

def dit_block(x, condition, modulation, weights):
    # La salida de la proyección se agrupa como shift, scale y gate por rama.
    shift_a, scale_a, gate_a, shift_m, scale_m, gate_m = np.split(condition @ modulation,6,axis=-1)
    a = attention(layernorm(x)*(1+scale_a[:,None,:])+shift_a[:,None,:],weights[:4])
    y = x + gate_a[:,None,:]*a
    m = mlp(layernorm(y)*(1+scale_m[:,None,:])+shift_m[:,None,:],weights[4:])
    return y+gate_m[:,None,:]*m

b,n,d = 2,5,4
x = rng.normal(size=(b,n,d)); condition = rng.normal(size=(b,d))
weights = [rng.normal(scale=.3,size=(d,d)) for _ in range(4)]
weights += [rng.normal(scale=.3,size=(d,2*d)),rng.normal(scale=.3,size=(2*d,d))]
modulation = np.zeros((d,6*d))
y = dit_block(x,condition,modulation,weights)
assert np.array_equal(y,x)

# Pérdida lineal elegida para que las derivadas de las compuertas sean visibles.
probe = rng.normal(size=x.shape)
a = attention(layernorm(x),weights[:4]); m = mlp(layernorm(x),weights[4:])
gate_grad = np.concatenate(((probe*a).sum(axis=1),(probe*m).sum(axis=1)),axis=1)
expected = np.zeros_like(modulation)
expected[:,2*d:3*d] = condition.T @ gate_grad[:,:d]
expected[:,5*d:6*d] = condition.T @ gate_grad[:,d:]

def loss(matrix):
    return float((probe*dit_block(x,condition,matrix,weights)).sum())

eps = 1e-5
numeric = np.zeros_like(modulation)
for i in range(d):
    for j in range(6*d):
        delta = np.zeros_like(modulation); delta[i,j] = eps
        numeric[i,j] = (loss(modulation+delta)-loss(modulation-delta))/(2*eps)
error = np.max(np.abs(numeric-expected))
assert error < 1e-8
assert np.linalg.norm(expected[:,2*d:3*d]) > 0 and np.linalg.norm(expected[:,5*d:6*d]) > 0
print(f'Bloque inicial: identidad exacta; error máximo de gradiente {error:.2e}')
print('Normas de gradientes de compuertas:', *(f'{np.linalg.norm(expected[:,s:s+d]):.6f}' for s in (2*d,5*d)))
print('Las columnas de escala y desplazamiento no reciben gradiente en este primer paso.')
