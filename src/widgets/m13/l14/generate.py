import json,time
from pathlib import Path
import numpy as np
out=Path(__file__).parent
rng=np.random.default_rng(1401)
x=np.linspace(-2,2,40); K=np.exp(-((x[:,None]-x[None,:])**2)/(2*.5**2))
f=np.sin(2*x); y=f+rng.normal(0,.18,len(x)); eig,U=np.linalg.eigh(K);order=np.argsort(eig)[::-1]; eig=eig[order];U=U[:,order]
spectral={'x':x.tolist(),'y':y.tolist(),'f':f.tolist(),'eig':eig.tolist(),'U':U.tolist()}
data=[]
for n in [40,80,160]:
  for rep in range(3):
    rng=np.random.default_rng(140100+n*10+rep);x=rng.uniform(-2,2,n);test=np.linspace(-2,2,201); y=np.sin(2*x)+rng.normal(0,.2,n); target=np.sin(2*test); lam=.01
    K=np.exp(-((x[:,None]-x[None,:])**2)/(2*.5**2));Kt=np.exp(-((test[:,None]-x[None,:])**2)/(2*.5**2)); exact=Kt@np.linalg.solve(K+n*lam*np.eye(n),y); base=float(np.mean((exact-target)**2));
    w=rng.normal(0,2,128); phase=rng.uniform(0,2*np.pi,128)
    for p in [8,16,32,64,128]:
      Z=np.sqrt(2/p)*np.cos(x[:,None]*w[:p]+phase[:p]); Zt=np.sqrt(2/p)*np.cos(test[:,None]*w[:p]+phase[:p]);
      pred=Zt@np.linalg.solve(Z.T@Z+n*lam*np.eye(p),Z.T@y)
      grid=np.linspace(-2,2,51);Zg=np.sqrt(2/p)*np.cos(grid[:,None]*w[:p]+phase[:p]);G=np.exp(-((grid[:,None]-grid[None,:])**2)/(2*.5**2));err=float(np.max(np.abs(Zg@Zg.T-G)))
      data.append({'n':n,'p':p,'rep':rep,'kernelError':err,'test':float(np.mean((pred-target)**2)),'exact':base})
(out/'spectral.json').write_text(json.dumps(spectral,ensure_ascii=False),encoding='utf-8')
(out/'features.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print('escritos espectro y',len(data),'mediciones; semillas 1401 y 140100+10n+rep')
