import json
from pathlib import Path
import numpy as np

rng=np.random.default_rng(1305)
angles=np.arange(64)*2*np.pi/64
W=np.stack((np.cos(angles),np.sin(angles)),axis=0)
distance=np.minimum(angles,2*np.pi-angles)/np.pi
rows=[]
for noise in [0.,.1,.3,.49]:
    for n in [32,64,128,256,512,1024,2048]:
        losses=[]
        for _ in range(200):
            x=rng.normal(size=(n,2)); clean=x[:,0]>=0
            y=np.logical_xor(clean,rng.random(n)<noise)
            empirical=np.mean((x@W>=0)!=y[:,None],axis=0)
            ties=np.flatnonzero(empirical==np.min(empirical))
            h=int(ties[rng.integers(len(ties))])
            losses.append(float((1-2*noise)*distance[h]))
        rows.append({'noise':noise,'n':n,'excess':float(np.mean(losses)),'se':float(np.std(losses,ddof=1)/np.sqrt(len(losses))),'reps':len(losses)})
out={'seed':1305,'angles':64,'rows':rows}
path=Path('src/widgets/m13/l05/curves.json');path.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('guardado',path,'configuraciones',len(rows))
