"""Contraste de HC0, proyección y pruebas AR dentro/fuera de raíces."""
import numpy as np
from linearmodels.iv import IV2SLS
from iv import iv2sls,ar_test,ar_set,anderson_rubin_grid

rng=np.random.default_rng(402);n=500
x=np.column_stack((np.ones(n),rng.normal(size=n)))
z=rng.normal(size=n);u=rng.normal(size=n);d=.6*z+.3*x[:,1]+u
y=2*d+.4*x[:,1]+.7*u+rng.normal(size=n)
b,se=iv2sls(y,d,z,x)
reference=IV2SLS(y,x,d,z).fit(cov_type='robust',debiased=False)
assert np.allclose(b,reference.params.to_numpy(),rtol=1e-9,atol=1e-9)
assert np.allclose(se,reference.std_errors.to_numpy(),rtol=1e-9,atol=1e-9)
grid=np.linspace(-8,8,1001);accepted=anderson_rubin_grid(y,d,z,x,grid)
intervals=ar_set(y,d,z,x)
for point,actual in zip(grid,accepted):
    expected=any(lo<=point<=hi for lo,hi in intervals)
    assert expected==actual,(point,intervals)
assert ar_test(y,d,z,x,2)[0]
for seed in range(30):
    rng=np.random.default_rng(seed);n=60;x=np.ones((n,1));z=rng.normal(size=n)
    d=.05*z+rng.normal(size=n);y=2*d+rng.normal(size=n)
    intervals=ar_set(y,d,z,x)
    accepted=anderson_rubin_grid(y,d,z,x,grid[::20])
    for point,actual in zip(grid[::20],accepted):
        assert any(lo<=point<=hi for lo,hi in intervals)==actual,(seed,point,intervals)
print('2SLS y HC0 coinciden con linearmodels; conjunto AR coincide con rejilla')
