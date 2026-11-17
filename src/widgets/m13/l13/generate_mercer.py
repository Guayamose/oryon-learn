"""Nyström uniforme en 81 puntos para kernel gaussiano en [-1,1]."""
import json
from pathlib import Path
import numpy as np
x=np.linspace(-1,1,81); result=[]
for ell in (.15,.3,.6,1.):
    K=np.exp(-((x[:,None]-x[None,:])**2)/(2*ell**2)); values,vectors=np.linalg.eigh(K/len(x));order=np.argsort(values)[::-1];values=values[order];vectors=vectors[:,order]*np.sqrt(len(x))
    for j in range(4):
        i=np.argmax(np.abs(vectors[:,j])); vectors[:,j]*=np.sign(vectors[i,j])
    result.append({'ell':ell,'x':x.tolist(),'eigenvalues':values[:20].tolist(),'eigenfunctions':vectors[:,:4].T.tolist()})
Path(__file__).with_name('mercer.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
