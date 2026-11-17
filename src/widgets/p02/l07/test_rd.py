"""Contrastar salto, HC0 y corrección de sesgo con rdrobust."""
import numpy as np
from rdrobust import rdrobust
from rd import local_linear_rd,bandwidth_cv,bandwidth_mse_grid

rng=np.random.default_rng(701);x=rng.uniform(-1,1,3000)
y=1.5+2*(x>=0)+x+2*x*x+rng.normal(0,.4,len(x))
for h,b,kernel in [(.5,.7,'triangular'),(.7,.7,'triangular'),(.8,.5,'triangular'),(.6,.8,'uniform')]:
    a=local_linear_rd(x,y,h=h,b=b,kernel=kernel)
    r=rdrobust(y,x,h=h,b=b,kernel=kernel,vce='hc0')
    assert np.allclose([a['estimate'],a['se'],a['bias_corrected'],a['se_robust'],*a['ci_robust']],
        [r.coef.loc['Conventional','Coeff'],r.se.loc['Conventional','Std. Err.'],r.coef.loc['Robust','Coeff'],
         r.se.loc['Robust','Std. Err.'],r.ci.loc['Robust','CI Lower'],r.ci.loc['Robust','CI Upper']],atol=1e-8)
    assert abs(a['bias_corrected']-2)<.15
candidates=[.3,.5,.8]
choice,scores=bandwidth_cv(x,y,candidates,validation_radius=.3)
assert choice==candidates[int(np.argmin(scores))] and np.isfinite(scores).all()
choice,scores=bandwidth_mse_grid(x,y,candidates,pilot=.9)
assert choice==candidates[int(np.argmin(scores))] and np.isfinite(scores).all()
print('RD, HC0, corrección de sesgo y selectores contrastados')
