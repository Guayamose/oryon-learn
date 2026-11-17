"""Ejecutar tras definir qhat: datos y modelos, 1000 particiones."""
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor
rng=np.random.default_rng(30)
def sigma(x):return .15+.40/(1+np.exp(-2*x))
x=rng.uniform(-3,3,2500);y=np.sin(x)+sigma(x)*rng.normal(size=len(x));tr=np.arange(500);pool=np.arange(500,2500)
mean_model=GradientBoostingRegressor(n_estimators=80,max_depth=2,random_state=30).fit(x[tr,None],y[tr])
lower_model=GradientBoostingRegressor(loss='quantile',alpha=.05,n_estimators=80,max_depth=2,random_state=30).fit(x[tr,None],y[tr])
upper_model=GradientBoostingRegressor(loss='quantile',alpha=.95,n_estimators=80,max_depth=2,random_state=30).fit(x[tr,None],y[tr])
xx=x[pool];yy=y[pool];m=mean_model.predict(xx[:,None]);lo=lower_model.predict(xx[:,None]);hi=upper_model.predict(xx[:,None]);sc=sigma(xx)
S={'residuo':abs(yy-m),'normalizado':abs(yy-m)/sc,'cqr':np.maximum(lo-yy,yy-hi)}
coverage={name:[] for name in S};width={name:[] for name in S};rg=np.random.default_rng(32)
for _ in range(1000):
    order=rg.permutation(len(xx));cal=order[:400];test=order[400:]
    for name in S:
        q=qhat(S[name][cal],.1)
        if name=='residuo':a,b=m[test]-q,m[test]+q
        elif name=='normalizado':a,b=m[test]-q*sc[test],m[test]+q*sc[test]
        else:a,b=lo[test]-q,hi[test]+q
        coverage[name].append(np.mean((yy[test]>=a)&(yy[test]<=b)));width[name].append(np.mean(b-a))
for name in S:print(name,'cobertura media',np.mean(coverage[name]),'anchura media',np.mean(width[name]))
