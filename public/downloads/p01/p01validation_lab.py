"""Experimentos sintéticos con identidad de evento y etiquetas compartidas."""
from itertools import combinations
import numpy as np
from sklearn.model_selection import KFold
from sklearn.neighbors import KNeighborsClassifier
from sklearn.metrics import roc_auc_score,mean_squared_error
from p01validation import PurgedKFold,CombinatorialPurgedCV,paths_six_two,nested_ridge
def experiment():
    rng=np.random.default_rng(4107);groups=80;per=10;n=groups*per
    fingerprint=rng.normal(size=(groups,3));labels=rng.integers(0,2,groups)
    x=np.repeat(fingerprint,per,axis=0)+rng.normal(0,.0001,(n,3))
    y=np.repeat(labels,per);starts=np.repeat(np.arange(groups)*20,per);ends=starts+9
    naive=np.zeros(n);purged=np.zeros(n)
    for tr,te in KFold(5,shuffle=True,random_state=10).split(x):
        naive[te]=KNeighborsClassifier(n_neighbors=1).fit(x[tr],y[tr]).predict_proba(x[te])[:,1]
    cv=PurgedKFold(starts,ends,5,embargo=2)
    for tr,te in cv.split(x):
        purged[te]=KNeighborsClassifier(n_neighbors=1).fit(x[tr],y[tr]).predict_proba(x[te])[:,1]
    print('AUC k-fold aleatoria:',roc_auc_score(y,naive),'| AUC purgada por bloques:',roc_auc_score(y,purged))
    # Las probabilidades del 1-NN son binarias: AUC=(sensibilidad+especificidad)/2.
    ids=np.random.default_rng(41070).integers(0,groups,(1000,groups))
    yy=y.reshape(groups,per)[ids];pp=purged.reshape(groups,per)[ids]
    boot=.5*((yy*pp).sum(axis=(1,2))/yy.sum(axis=(1,2))+((1-yy)*(1-pp)).sum(axis=(1,2))/(1-yy).sum(axis=(1,2)))
    print('IC AUC purgada, remuestreo de grupos con predicciones fijas:',np.quantile(boot,[.025,.975]))
    blocks=np.array_split(np.arange(n),6);cv2=CombinatorialPurgedCV(starts,ends,6,2,2)
    predictions={}
    for pair,(tr,te) in zip(combinations(range(6),2),cv2.split(x)):
        prob=KNeighborsClassifier(n_neighbors=1).fit(x[tr],y[tr]).predict_proba(x[te])[:,1]
        predictions[pair]=dict(zip(te,prob))
    aucs=[]
    for path in paths_six_two():
        forecast=np.full(n,np.nan)
        for pair in path:
            for i,v in predictions[pair].items(): forecast[i]=v
        assert np.isfinite(forecast).all()
        aucs.append(roc_auc_score(y,forecast))
    print('CPCV: 15 divisiones, 5 caminos, AUC:',np.round(aucs,3))
    z=rng.normal(size=(240,3));target=.15*z[:,0]+rng.normal(0,1,240);label_end=np.arange(240)+3
    pred,choice=nested_ridge(z,target,label_end,initial=120,test_size=20,window=100)
    mask=np.isfinite(pred)
    print('Walk-forward: evaluaciones',mask.sum(),'| MSE',mean_squared_error(target[mask],pred[mask]),'| alfas elegidas',choice)
if __name__=='__main__': experiment()
