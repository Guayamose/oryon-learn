"""Auditoría didáctica: Wisconsin Breast Cancer (sklearn), shift simulado."""
import numpy as np
from scipy.optimize import minimize_scalar
from scipy.special import expit,logit
from sklearn.datasets import load_breast_cancer
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score,log_loss

def ece(probs,labels,n_bins=10,strategy='width'):
    p=np.asarray(probs);y=np.asarray(labels);conf=np.maximum(p,1-p);correct=(p>=.5)==y
    if strategy=='width':groups=[np.where((conf>=lo)&((conf<hi) if i<n_bins-1 else (conf<=hi)))[0] for i,(lo,hi) in enumerate(zip(np.linspace(0,1,n_bins+1)[:-1],np.linspace(0,1,n_bins+1)[1:]))]
    elif strategy=='mass':groups=np.array_split(np.argsort(conf,kind='stable'),n_bins)
    else:raise ValueError('strategy debe ser width o mass')
    rows=[]
    for idx in groups:
        if len(idx):rows.append((len(idx),float(conf[idx].mean()),float(correct[idx].mean())))
    return sum(n/len(p)*abs(acc-c) for n,c,acc in rows),rows

def run():
    ds=load_breast_cancer();X=ds.data;y=ds.target
    Xtr,Xhold,ytr,yhold=train_test_split(X,y,test_size=.4,stratify=y,random_state=30)
    Xval,Xte,yval,yte=train_test_split(Xhold,yhold,test_size=.5,stratify=yhold,random_state=31)
    model=GradientBoostingClassifier(n_estimators=70,max_depth=2,random_state=30).fit(Xtr,ytr)
    def logits(data):return logit(np.clip(model.predict_proba(data)[:,1],1e-7,1-1e-7))
    zval=logits(Xval)
    def nll(logT):return log_loss(yval,expit(zval/np.exp(logT)),labels=[0,1])
    T=float(np.exp(minimize_scalar(nll,bounds=(-2,2),method='bounded').x))
    train_p=expit(logits(Xtr)/T);base_z=logits(Xte);base_p=expit(base_z/T)
    rng=np.random.default_rng(30);noise=rng.normal(size=Xte.shape)*Xtr.std(axis=0)
    print('Wisconsin Breast Cancer',len(Xtr),len(Xval),len(Xte),'T validación',T)
    for intensity in (0.,.25,.5,1.,2.):
        p=expit(logits(Xte+intensity*noise)/T);err,rows=ece(p,yte)
        print('corrupción',intensity,'accuracy',accuracy_score(yte,p>=.5),'NLL',log_loss(yte,p,labels=[0,1]),'ECE anchura',err)
    true_train=np.where(ytr,train_p,1-train_p);true_test=np.where(yte,base_p,1-base_p)
    print('confianza clase verdadera train/test',true_train.mean(),true_test.mean(),'brecha',true_train.mean()-true_test.mean())
    # Selección por x: el conjunto cambia su marginal; condicionada en x,
    # la regla de selección no consulta la etiqueta. Sin soporte completo.
    mask=Xte[:,0]>=np.median(Xtr[:,0])
    print('selección por primera variable n',int(mask.sum()),'accuracy',accuracy_score(yte[mask],base_p[mask]>=.5),'ECE',ece(base_p[mask],yte[mask])[0])
    print('ECE masa test',ece(base_p,yte,strategy='mass')[0])
    return model,(Xtr,ytr,Xval,yval,Xte,yte),T,noise

if __name__=='__main__':run()
