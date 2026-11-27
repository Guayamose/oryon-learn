"""Reconstruye los modelos y datos mostrados en RashomonExplorer.

Uso: python rashomon_generate.py --output rashomon-data.json [--data archivo.zip]
Sin --data descarga el archivo de UCI. Requiere pandas, xlrd y scikit-learn.
"""
import argparse, hashlib, io, json, urllib.request, zipfile
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.metrics import accuracy_score

parser=argparse.ArgumentParser()
parser.add_argument('--output',required=True)
parser.add_argument('--data')
args=parser.parse_args()
url='https://archive.ics.uci.edu/static/public/350/default+of+credit+card+clients.zip'
raw=Path(args.data).read_bytes() if args.data else urllib.request.urlopen(url,timeout=120).read()
assert hashlib.sha256(raw).hexdigest()=='56c885f84457f6680f8438f02bfcdac9579323d8a94465ee5f26e32baa727602'
with zipfile.ZipFile(io.BytesIO(raw)) as z:
    table=pd.read_excel(io.BytesIO(z.read('default of credit card clients.xls')),header=1)
X=table[['PAY_0','PAY_2']].to_numpy(dtype=float); y=table['default payment next month'].to_numpy(dtype=int)
Xtr,Xhold,ytr,yhold=train_test_split(X,y,test_size=.4,stratify=y,random_state=17)
Xval,Xtest,yval,ytest=train_test_split(Xhold,yhold,test_size=.5,stratify=yhold,random_state=18)
rng=np.random.default_rng(67)
models=[]
for seed in range(40):
    bootstrap=rng.integers(0,len(Xtr),size=len(Xtr))
    if seed%2:
        model=DecisionTreeClassifier(max_depth=2+(seed%3),min_samples_leaf=50,random_state=seed)
        family='árbol'
    else:
        model=LogisticRegression(C=[.1,1.,10.][seed%3],max_iter=300,random_state=seed)
        family='logística'
    model.fit(Xtr[bootstrap],ytr[bootstrap])
    acc=accuracy_score(yval,model.predict(Xval))
    models.append((acc,seed,family,model))
best=max(row[0] for row in models)
chosen=[row for row in models if row[0]>=best-.01][:20]
if len(chosen)<20: raise RuntimeError(f'solo {len(chosen)} modelos a 0.01 del mejor')
# Fijar entradas de test por pares únicos ordenados; no se eligen por las explicaciones.
pairs,counts=np.unique(Xtest,axis=0,return_counts=True)
rank=np.argsort(-counts,kind='stable')[:8]; cases=pairs[rank]; case_counts=counts[rank]
bg=Xtr[rng.choice(len(Xtr),size=200,replace=False)]
# Cambios discretos dentro del soporte de categorías observado, no recomendaciones de acción.
allowed=np.unique(Xtr,axis=0)
data=[]
for acc,seed,family,model in chosen:
    scores=model.predict_proba(allowed)[:,1]
    record={'family':family,'seed':seed,'val_accuracy':float(acc),'test_accuracy':float(accuracy_score(ytest,model.predict(Xtest))),'cases':[]}
    base=float(model.predict_proba(bg)[:,1].mean())
    for case in cases:
        rows1=bg.copy();rows1[:,0]=case[0]
        rows2=bg.copy();rows2[:,1]=case[1]
        v1=float(model.predict_proba(rows1)[:,1].mean());v2=float(model.predict_proba(rows2)[:,1].mean())
        full=float(model.predict_proba(case[None,:])[0,1])
        phi1=((v1-base)+(full-v2))/2; phi2=((v2-base)+(full-v1))/2
        eligible=allowed[(scores>=.5)!=(full>=.5)]
        if len(eligible):
            dist=np.linalg.norm(eligible-case,axis=1);index=int(np.argmin(dist));cf=eligible[index].tolist();distance=float(dist[index])
        else: cf=None;distance=None
        record['cases'].append({'phi1':phi1,'phi2':phi2,'p':full,'cf':cf,'distance':distance})
    data.append(record)
payload={'source':'UCI Default of Credit Card Clients; PAY_0, PAY_2','threshold':.5,'best_validation_accuracy':float(best),'cases':cases.tolist(),'case_counts':case_counts.tolist(),'models':data}
Path(args.output).write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf-8')
print('modelos',len(data),'mejor validación',best,'rango validación',min(r['val_accuracy'] for r in data),max(r['val_accuracy'] for r in data))
print('familias',sorted({r['family'] for r in data}),'casos',len(cases))
print('rango test',min(r['test_accuracy'] for r in data),max(r['test_accuracy'] for r in data))
