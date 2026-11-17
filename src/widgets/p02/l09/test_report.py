"""Prueba del emparejamiento bootstrap y validaciones del informe."""
import numpy as np
import pandas as pd
from report import analyze,percentile
from estimators import COVARIATES,att_scores

rng=np.random.default_rng(108)
def frame(n,t):
    x=rng.normal(size=(n,len(COVARIATES)))
    out=pd.DataFrame(x,columns=COVARIATES);out['treat']=t
    out['re78']=2*t+out.age+.2*out.education+rng.normal(size=n)
    return out
treated=frame(30,1);controls=frame(40,0);psid=frame(60,0)
experimental=pd.concat([treated,controls],ignore_index=True)
observational=pd.concat([treated,psid],ignore_index=True)
a=analyze(experimental,observational,repetitions=4,seed=45)
rng=np.random.default_rng(45);delta=[]
for _ in range(4):
    tr=treated.iloc[rng.integers(len(treated),size=len(treated))]
    co=controls.iloc[rng.integers(len(controls),size=len(controls))]
    ps=psid.iloc[rng.integers(len(psid),size=len(psid))]
    score,_=att_scores(pd.concat([tr,ps],ignore_index=True))
    delta.append(score['aipw']-(tr.re78.mean()-co.re78.mean()))
assert np.allclose(a['difference_obs_minus_exp']['interval'],percentile(delta))
assert a['bootstrap']['successful']==4 and a['bootstrap']['failed']==0
try:analyze(experimental,observational.iloc[::-1],repetitions=4)
except ValueError:pass
else:raise AssertionError('Se deben comprobar los tratados emparejados')
try:percentile([1])
except ValueError:pass
else:raise AssertionError('Un intervalo requiere al menos dos réplicas')
print('Bootstrap emparejado, validación y percentiles: pasan')
