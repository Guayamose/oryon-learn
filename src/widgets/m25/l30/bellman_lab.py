"""Actualización compartida aprendida para Bellman-Ford ponderado.

Requiere NumPy. Genera grafos no dirigidos, aprende tres parámetros por
mínimos cuadrados y evalúa rollouts libres. Las operaciones min/suma/media
incluyen el estado propio; el centinela finito limita distancias a 100.
"""
import json
from pathlib import Path
import numpy as np

rng=np.random.default_rng(84)
CAP=100.0

def graph(n):
    # Un árbol garantiza conectividad; el resto crea ciclos de forma dispersa.
    pairs={(i,int(rng.integers(i))) for i in range(1,n)}
    for _ in range(n):
        i,j=rng.choice(n,2,replace=False)
        pairs.add((max(i,j),min(i,j)))
    edges=np.array(sorted(pairs),dtype=int)
    weights=rng.uniform(0.1,1.0,len(edges))
    return np.concatenate((edges[:,0],edges[:,1])),np.concatenate((edges[:,1],edges[:,0])),np.tile(weights,2)

def features(state, g, kind):
    src,dst,w=g
    candidate=np.minimum(CAP,state[src]+w)
    if kind=='min':
        aggregate=state.copy();np.minimum.at(aggregate,dst,candidate)
    else:
        aggregate=state.copy();np.add.at(aggregate,dst,candidate)
        if kind=='mean':
            degree=np.ones(len(state));np.add.at(degree,dst,1)
            aggregate/=degree
    return np.stack([state,aggregate,np.ones(len(state))],axis=1)

def exact_step(state,g):return features(state,g,'min')[:,1]
def initial(n):
    d=np.full(n,CAP);d[0]=0
    return d

training=[]
for _ in range(160):
    g=graph(16);d=initial(16);sequence=[d]
    for _ in range(16):sequence.append(exact_step(sequence[-1],g))
    training.append((g,sequence))
models={}
for kind in ('min','sum','mean'):
    for supervision in ('pasos','final'):
        X=[];Y=[]
        for g,states in training:
            indices=range(6) if supervision=='pasos' else [0]
            for t in indices:
                X.append(features(states[t],g,kind));Y.append(states[t+1] if supervision=='pasos' else states[-1])
        models[kind,supervision]=np.linalg.lstsq(np.concatenate(X),np.concatenate(Y),rcond=None)[0]

results={f'{kind}_{sup}':[] for kind in ('min','sum','mean') for sup in ('pasos','final')}
for n in (16,32,64,128,256):
    errors={key:[] for key in models}
    for _ in range(12):
        g=graph(n);truth=initial(n)
        for _ in range(32):truth=exact_step(truth,g)
        for key,w in models.items():
            prediction=initial(n)
            for _ in range(32):prediction=np.clip(features(prediction,g,key[0])@w,0,CAP)
            errors[key].append(float(np.mean(np.abs(prediction-truth))))
    for key,values in errors.items():
        results[f'{key[0]}_{key[1]}'].append({'x':n,'y':float(np.mean(values))})
out={'results':results,'parameters':{f'{k[0]}_{k[1]}':v.tolist() for k,v in models.items()},
     'seed':84,'n_train':160,'n_test_each':12,'rollout_steps':32}
Path(__file__).with_name('bellman_results.json').write_text(json.dumps(out,indent=2),encoding='utf8')
print(json.dumps(out,indent=2))
