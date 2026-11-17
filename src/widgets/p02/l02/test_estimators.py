import numpy as np
from estimators import aipw_ate, kish

assert np.isclose(kish([1,2,3]),36/14)
assert np.isclose(kish([2,2,2]),3)
y=np.array([2.,1.,4.,3.]);t=np.array([1.,0.,1.,0.]);e=np.full(4,.5)
est,se=aipw_ate(y,t,np.ones(4),np.full(4,3.),e)
pseudo=np.array([0.,2.,4.,-2.])
assert np.isclose(est,pseudo.mean()) and np.isclose(se,pseudo.std(ddof=1)/2)
for bad in ([0.,.5,.5,.5],[1.,.5,.5,.5]):
    try:aipw_ate(y,t,np.ones(4),np.full(4,3.),bad)
    except ValueError:pass
    else:raise AssertionError('Propensity fuera de (0,1)')
# La verdad y tratamiento del generador son conocidos; dos rutas de robustez.
rng=np.random.default_rng(201);n=200000;x=rng.integers(0,2,n);true_e=.25+.5*x
t=rng.binomial(1,true_e);m0=1.+2*x;y=m0+2*t+rng.normal(size=n)
estimate_correct_e,_=aipw_ate(y,t,np.zeros(n),np.zeros(n),true_e)
estimate_correct_m,_=aipw_ate(y,t,m0,m0+2,np.full(n,.5))
assert abs(estimate_correct_e-2)<.08 and abs(estimate_correct_m-2)<.08
print('AIPW, errores estándar, positividad, ESS y dos rutas de robustez: pasan')
