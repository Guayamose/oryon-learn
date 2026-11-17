"""Clases finitas anidadas de clasificadores polinómicos con coeficientes ternarios."""
import itertools,json,math
from pathlib import Path
import numpy as np
rng=np.random.default_rng(1310)
x=rng.uniform(-1,1,3000); probability=.5+.35*np.sin(4*x);y=rng.binomial(1,probability)
train=x[:1000]; yt=y[:1000];test=x[1000:];yv=y[1000:]; result=[]
for k in range(7):
    coefs=np.array(list(itertools.product((-1,0,1),repeat=k+1)))
    h=(np.vander(train,k+1,increasing=True)@coefs.T>=0)
    ht=(np.vander(test,k+1,increasing=True)@coefs.T>=0)
    for n in (30,100,300,1000):
        errs=(h[:n]!=yt[:n,None]).mean(axis=0); best=int(np.argmin(errs))
        result.append({'degree':k,'n':n,'card':len(coefs),'train':float(errs[best]),'test':float(np.mean(ht[:,best]!=yv))})
Path(__file__).with_name('srm.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
