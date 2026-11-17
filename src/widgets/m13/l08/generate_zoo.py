"""Simula un ERM en una subclase finita de semiespacios afines."""
import json, math
from pathlib import Path
import numpy as np

rng = np.random.default_rng(1308)
rows=[]
for p in (2,5,10):
    weights=rng.normal(size=(64,p+1)); weights/=np.linalg.norm(weights,axis=1,keepdims=True)
    x=np.column_stack((rng.normal(size=(4000,p)),np.ones(4000)))
    pred=(x@weights.T>=0); truth=pred[:,17]
    uniform=rng.random(len(x))
    for noise in (0,.1,.3):
        y=np.logical_xor(truth,uniform<noise)
        for n in (50,100,250,500,1000):
            losses=pred[:n]!=y[:n,None]
            risk=losses.mean(axis=0); chosen=np.argmin(risk)
            test=np.mean(pred[1000:,chosen]!=y[1000:])
            # 1000 sorteos, cota superior de la media con fallo 0.01.
            signs=rng.choice(np.array([-1,1],dtype=np.int8),size=(1000,n))
            maxima=np.max(signs@losses.astype(np.int16),axis=1)/n
            rhat=maxima.mean(); upper=rhat+math.sqrt(2*math.log(100)/1000)
            rbound=float(risk[chosen]+2*upper+3*math.sqrt(math.log(50)/(2*n)))
            d=p+1; traces=sum(math.comb(n,i) for i in range(min(d,n)+1))
            vcbound=float(risk[chosen]+2*math.sqrt(2*math.log(traces)/n)+3*math.sqrt(math.log(40)/(2*n)))
            # Cota inferior de riesgo esperado en una distribución adversaria realizable.
            eps=min(1/16,(d-1)/(32*n))
            lower=4*eps*(1-8*eps/(d-1))**n
            rows.append(dict(p=p,noise=noise,n=n,test=float(test),excess=float(test-noise),train=float(risk[chosen]),rbound=rbound,vcbound=vcbound,mc=float(rhat),mcupper=upper,lower=lower))
Path(__file__).with_name('zoo.json').write_text(json.dumps(rows,indent=2),encoding='utf-8')
