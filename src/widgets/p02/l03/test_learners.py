"""Contrastes de forma y recuperación en un problema sin ruido."""
import numpy as np
from ihdp import learners

rng=np.random.default_rng(42)
x=rng.normal(size=(600,3));t=np.r_[np.zeros(300,dtype=int),np.ones(300,dtype=int)]
y=2*t.astype(float)
test=rng.normal(size=(20,3))
for name,effects in learners(x,t,y,test).items():
    assert effects.shape==(20,) and np.isfinite(effects).all(),name
    assert np.sqrt(np.mean((effects-2)**2))<0.2,(name,effects)
print('Los cinco learners recuperan efecto constante 2 sin ruido y devuelven formas válidas')
