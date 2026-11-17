"""Riesgo-cobertura: expectativa de desempate uniforme, AURC y E-AURC."""
import numpy as np
from sklearn.datasets import make_moons
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier

def risk_curve(confidence,correct):
    confidence=np.asarray(confidence,dtype=float);correct=np.asarray(correct,dtype=bool)
    if len(confidence)==0 or len(confidence)!=len(correct):raise ValueError('entradas no vacías e iguales')
    order=np.argsort(-confidence,kind='stable');scores=confidence[order];errors=(~correct[order]).astype(float)
    n=len(errors);risks=np.empty(n);previous=0.;start=0
    while start<n:
        end=start+1
        while end<n and scores[end]==scores[start]:end+=1
        g=end-start;block=errors[start:end].sum()
        # En un empate, expectativa sobre todas las permutaciones equiprobables.
        j=np.arange(1,g+1);risks[start:end]=(previous+j*block/g)/(start+j)
        previous+=block;start=end
    return np.arange(1,n+1)/n,risks
def aurc(confidence,correct):
    _,risk=risk_curve(confidence,correct);return float(risk.mean())
def e_aurc(confidence,correct):
    correct=np.asarray(correct,dtype=bool);return aurc(confidence,correct)-aurc(correct.astype(float),correct)
def entropy(p):
    p=np.clip(p,1e-12,1);return -np.sum(p*np.log(p),axis=-1)
def summarize(predictions,y,cost):
    p=np.mean(predictions,axis=0);msp=np.max(p,axis=1);correct=p.argmax(1)==y
    scores={'MSP':msp,'menos entropía':-entropy(p),'menos MI':-(entropy(p)-np.mean(entropy(predictions),axis=0))}
    for name,score in scores.items():print(name,'AURC',aurc(score,correct),'E-AURC',e_aurc(score,correct))
    keep=msp>=1-cost;print('Chow c',cost,'cobertura',keep.mean(),'riesgo empírico',float(np.mean(~correct[keep])) if keep.any() else 'sin aceptadas')
    return scores,correct

if __name__=='__main__':
    X,y=make_moons(n_samples=700,noise=.23,random_state=30);xtr,xte,ytr,yte=train_test_split(X,y,test_size=.4,stratify=y,random_state=30)
    models=[MLPClassifier(hidden_layer_sizes=(20,20),alpha=.01,max_iter=250,random_state=30+i).fit(xtr,ytr) for i in range(5)]
    for shift in (np.array([0.,0.]),np.array([.5,.3])):
        p=np.stack([m.predict_proba(xte+shift) for m in models]);print('shift',shift);summarize(p,yte,.15)
