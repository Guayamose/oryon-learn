import json
from pathlib import Path
import numpy as np
from numpy.polynomial.legendre import legvander

rng = np.random.default_rng(1303)
grid = np.linspace(-1, 1, 101)
truth = np.sin(np.pi * grid)
samples = []
for _ in range(50):
    x = rng.uniform(-1, 1, 40)
    y = np.sin(np.pi*x) + rng.normal(0, .3, 40)
    samples.append((x,y))
sets = {}
for d in [1,3,5]:
    fits=[]
    for x,y in samples:
        coeff = np.linalg.lstsq(legvander(x,d), y,rcond=None)[0]
        fits.append((legvander(grid,d)@coeff).tolist())
    sets[f'poly{d}']=fits
for k in [1,5,15]:
    fits=[]
    for x,y in samples:
        ids=np.argsort(np.abs(grid[:,None]-x[None,:]),axis=1,kind='stable')[:,:k]
        fits.append(y[ids].mean(axis=1).tolist())
    sets[f'knn{k}']=fits
data={'seed':1303,'n':40,'B':50,'sigma':.3,'grid':grid.tolist(),'truth':truth.tolist(),'fits':sets}
path=Path('src/widgets/m13/l03/data.json')
path.write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
print('guardado',path, 'configuraciones',len(sets))
