"""Invariantes del símplex y recuperación SDID en datos sin ruido."""
import numpy as np
from synth import synth_weights,fit_sdid

A=np.array([[0.,1.,2.],[1.,0.,2.],[2.,1.,0.],[0.,2.,1.]])
truth=np.array([.2,.3,.5]);target=A@truth
w=synth_weights(A,target)
assert np.all(w>=-1e-9) and abs(w.sum()-1)<1e-9
assert np.linalg.norm(A@w-target)<1e-5
Y=np.array([[i+2*t for t in range(8)] for i in range(6)],float)
Y[-1,4:]+=3
result=fit_sdid(Y,5,pre=4)
assert abs(result['estimate']-3)<1e-5
assert abs(result['omega'].sum()-1)<1e-8 and abs(result['lambda'].sum()-1)<1e-8
print('Símplex y SDID con efecto conocido pasan')
