"""Réplicas sintéticas reproducibles para estabilidad y regularización."""
import json
from pathlib import Path
import numpy as np
from sklearn.neighbors import KNeighborsClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.linear_model import RidgeClassifier, LogisticRegression

rng=np.random.default_rng(1311)
def sample(n):
    x=rng.normal(size=(n,2)); x/=np.maximum(1,np.linalg.norm(x,axis=1,keepdims=True)); p=1/(1+np.exp(-(2*x[:,0]-x[:,1])))
    return x,np.where(rng.random(n)<p,1,-1)
algorithms=[('1-NN',lambda:KNeighborsClassifier(n_neighbors=1)),('5-NN',lambda:KNeighborsClassifier(n_neighbors=5)),('15-NN',lambda:KNeighborsClassifier(n_neighbors=15)),('árbol d=2',lambda:DecisionTreeClassifier(max_depth=2,random_state=0)),('árbol d=5',lambda:DecisionTreeClassifier(max_depth=5,random_state=0)),('árbol libre',lambda:DecisionTreeClassifier(random_state=0)),('ridge α=1',lambda:RidgeClassifier(alpha=1)),('ridge α=20',lambda:RidgeClassifier(alpha=20)),('logística C=1',lambda:LogisticRegression(C=1,fit_intercept=False)),('logística C=.1',lambda:LogisticRegression(C=.1,fit_intercept=False))]
measure=[]
for name,factory in algorithms:
    gaps=[]; replacements=[]
    for rep in range(100):
        x,y=sample(80); xt,yt=sample(1000); xr,yr=sample(1); i=int(rng.integers(len(y)))
        model=factory().fit(x,y); old=int(model.predict(x[i:i+1])[0]!=y[i]); gap=np.mean(model.predict(xt)!=yt)-np.mean(model.predict(x)!=y)
        xx=x.copy(); yy=y.copy(); xx[i]=xr[0]; yy[i]=yr[0]; changed=factory().fit(xx,yy)
        gaps.append(float(gap)); replacements.append(float(int(changed.predict(x[i:i+1])[0]!=y[i])-old))
    measure.append({'name':name,'gap':float(np.mean(gaps)),'gap_se':float(np.std(gaps,ddof=1)/10),'replace':float(np.mean(replacements)),'replace_se':float(np.std(replacements,ddof=1)/10),'reps':100})
trade=[]
for n in (30,100,300,1000):
    x,y=sample(n); xt,yt=sample(3000)
    for lam in (.001,.002,.005,.01,.02,.05,.1,.2,.5,1):
        model=LogisticRegression(C=1/(2*n*lam),fit_intercept=False,solver='lbfgs',max_iter=2000,tol=1e-10).fit(x,y);w=model.coef_[0]
        train=np.logaddexp(0,-y*(x@w)).mean();test=np.logaddexp(0,-yt*(xt@w)).mean()
        trade.append({'n':n,'lambda':lam,'train':float(train),'test':float(test),'beta':float(2/(lam*n)),'norm':float(np.linalg.norm(w))})
Path(__file__).with_name('stability.json').write_text(json.dumps(measure,ensure_ascii=False,indent=2),encoding='utf-8')
Path(__file__).with_name('trade.json').write_text(json.dumps(trade,indent=2),encoding='utf-8')
