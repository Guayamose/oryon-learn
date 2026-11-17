"""Comparación sintética fuera de muestra; no representa carteras reales."""
import numpy as np
import pandas as pd
from sklearn.covariance import ledoit_wolf
from p01portfolio import ledoit_wolf_identity,minvar,risk_parity,constrained,ewma_weights
from p01vector import backtest
def experiment():
    rng=np.random.default_rng(4106);p=25;ntrain=40;ntest=756
    exposures=rng.normal(0,.004,(p,3))
    cov=exposures@exposures.T+np.diag(rng.uniform(.00004,.0001,p))
    train=rng.multivariate_normal(np.zeros(p),cov,ntrain)
    # Flujos independientes de entrenamiento y evaluación; la escala de 2 se fijó tras un piloto separado.
    test=np.random.default_rng(41060).multivariate_normal(np.zeros(p),cov,ntest)
    sample=np.cov(train,rowvar=False,bias=True)
    shrink,a=ledoit_wolf_identity(train);reference,b=ledoit_wolf(train)
    weights={'Igual':np.ones(p)/p,'Muestral':minvar(sample),'Ledoit-Wolf':minvar(shrink)}
    print('Diferencia máxima frente a sklearn:',np.max(abs(reference-shrink)),'| intensidad:',a,'| referencia:',b)
    print('Condición muestral:',np.linalg.cond(sample),'| contraída:',np.linalg.cond(shrink))
    for name,w in weights.items():
        returns=test@w
        print(name,'varianza diaria test:',np.var(returns,ddof=1),'| vol anual test:',np.std(returns,ddof=1)*np.sqrt(252),'| apalancamiento bruto:',np.abs(w).sum())
    w=weights['Ledoit-Wolf']
    signal=pd.DataFrame(np.tile(w,(ntest+1,1)))
    aligned=pd.DataFrame(np.vstack([np.zeros(p),test]))
    net,_,_=backtest(signal,aligned,0)
    print('Diferencia respecto al motor vectorizado:',np.max(abs(net.to_numpy()[1:]-test@w)))
    rp=risk_parity(shrink);rc=rp*(shrink@rp);print('Paridad: rango contribuciones relativas:',float((rc/rc.sum()).min()),float((rc/rc.sum()).max()))
    beta=np.linspace(.7,1.3,p)
    sector=np.r_[np.ones(12),-np.ones(13)]
    signal=rng.normal(0,.01,p)
    wc=constrained(signal,shrink,np.zeros(p),beta,sector,risk_aversion=3,turnover_penalty=.0001)
    print('Restringida: suma, beta, sector, bruto y max peso:',wc.sum(),beta@wc,sector@wc,np.abs(wc).sum(),np.max(abs(wc)))
    # Un único flujo fijo; escala causal usando solo los retornos previos.
    raw=2*(test@weights['Igual']); scale=ewma_weights(raw,target=.10,initial=2*np.std(train@weights['Igual'],ddof=1))
    actual=raw*scale
    print('Vol objetivo 10 %; tres años fuera de muestra:',np.round([np.std(actual[i:i+252],ddof=1)*np.sqrt(252) for i in range(0,756,252)],4),'| media de escala:',scale.mean())
    # Todas las capas sobre idénticos retornos; coste de 5 pb por cambio de peso.
    paths={name:np.tile(w,(ntest,1)) for name,w in weights.items()}
    paths['Paridad']=np.tile(rp,(ntest,1));paths['Restringida']=np.tile(wc,(ntest,1))
    paths['EWMA sobre 2x igual']=2*scale[:,None]*weights['Igual']
    print('Comparación común: 5 pb por cambio absoluto de peso, posición inicial cero, sin coste de deriva')
    for name,path in paths.items():
        previous=np.vstack([np.zeros((1,p)),path[:-1]])
        turnover=np.abs(path-previous).sum(axis=1)
        net=np.sum(path*test,axis=1)-.0005*turnover
        vol=np.std(net,ddof=1)*np.sqrt(252)
        sharpe=np.mean(net)/np.std(net,ddof=1)*np.sqrt(252)
        print(name,'vol',round(vol,4),'Sharpe neto',round(sharpe,3),
              'capital final',round(float(np.prod(1+net)),4),
              'rotación acumulada',round(float(turnover.sum()),3),
              'bruto medio',round(float(np.abs(path).sum(axis=1).mean()),3))
    print('Comparación adicional: escalado estático al 10 % previsto con entrenamiento; sin límite de apalancamiento')
    for name,w in {**weights,'Paridad':rp,'Restringida':wc}.items():
        sigma_train=np.std(train@w,ddof=1)*np.sqrt(252)
        multiplier=.10/sigma_train
        path=np.tile(multiplier*w,(ntest,1))
        turnover=np.abs(np.diff(np.vstack([np.zeros((1,p)),path]),axis=0)).sum(axis=1)
        net=np.sum(path*test,axis=1)-.0005*turnover
        print(name,'escala',round(multiplier,3),'vol test',round(np.std(net,ddof=1)*np.sqrt(252),4),
              'Sharpe neto',round(np.mean(net)/np.std(net,ddof=1)*np.sqrt(252),3),
              'capital final',round(float(np.prod(1+net)),4),'bruto',round(float(np.abs(path[0]).sum()),3))
if __name__=='__main__': experiment()
