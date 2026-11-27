"""Genera mapas de IG y SmoothGrad para una red real sobre sklearn digits.

Uso: python digits_generate.py --output digits-data.json
Requiere numpy y scikit-learn. El mapa se calcula sobre logits, no probabilidades.
"""
import argparse,json
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.metrics import accuracy_score

p=argparse.ArgumentParser();p.add_argument('--output',required=True);args=p.parse_args()
d=load_digits(); X=d.data/16.; y=d.target
train,test,ytrain,ytest=train_test_split(X,y,test_size=.25,stratify=y,random_state=17)
model=MLPClassifier(hidden_layer_sizes=(32,),activation='relu',max_iter=300,random_state=17,early_stopping=True).fit(train,ytrain)
prediction=model.predict(test);good=np.flatnonzero(prediction==ytest)
index=int(good[0]); x=test[index];label=int(ytest[index])
W1,W2=model.coefs_;b1,b2=model.intercepts_
def logit(rows):return (np.maximum(rows@W1+b1,0)@W2+b2)[:,label]
def grad(rows):return ((rows@W1+b1)>0)*W2[:,label] @ W1.T
def ig(base,steps):
    t=np.linspace(0,1,steps+1); rows=base[None,:]+t[:,None]*(x-base)[None,:]
    g=grad(rows);g[0]*=.5;g[-1]*=.5
    out=(x-base)*g.sum(axis=0)/steps
    return out, float(out.sum()-(logit(x[None,:])[0]-logit(base[None,:])[0]))
bases={'negra':np.zeros(64),'blanca':np.ones(64),'difuminada':gaussian_filter(x.reshape(8,8),1).ravel(),
       'ruido':np.random.default_rng(7).uniform(size=64),'media':train.mean(axis=0)}
steps=[8,16,32,64,128]
maps={name:[{'steps':n,'values':arr.tolist(),'error':error} for n in steps for arr,error in [ig(base,n)]] for name,base in bases.items()}
sigmas=[0.,.1,.3,.6];counts=[1,8,32,128];smooth={}
for sigma in sigmas:
    smooth[str(sigma)]={}
    for n in counts:
        maps4=[]
        for seed in range(4):
            random=np.random.default_rng(seed+121)
            noisy=x[None,:]+random.normal(scale=sigma,size=(n,64))
            maps4.append(grad(noisy).mean(axis=0))
        values=np.array(maps4)
        smooth[str(sigma)][str(n)]={'maps':values.tolist(),'mean_variance':float(values.var(axis=0).mean())}
payload={'image':x.tolist(),'label':label,'index':index,'accuracy':float(accuracy_score(ytest,prediction)),
         'baselines':{k:v.tolist() for k,v in bases.items()},'steps':steps,'ig':maps,'sigmas':sigmas,'counts':counts,'smooth':smooth}
Path(args.output).write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('test accuracy',payload['accuracy'],'digit',label,'test index',index,'iterations',model.n_iter_)
print('completeness errors', {k:[round(item['error'],6) for item in v] for k,v in maps.items()})
