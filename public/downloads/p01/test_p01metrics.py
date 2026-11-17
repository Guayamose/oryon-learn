import numpy as np
import pandas as pd
from p01metrics import sharpe,sharpe_hac_se,max_drawdown,tail,block_samples,factor_regression
def test_drawdown_recovery():
    assert max_drawdown([1,1.2,.9,1.1,1.2])==(0.25,1,2,4)
def test_tail():
    var,es=tail([-.1,-.05,.02,.03],.75)
    assert np.isclose(var,.0625) and np.isclose(es,.1)
def test_bootstrap_seed_and_hac():
    x=np.arange(1.,31.)
    assert np.array_equal(block_samples(x,np.random.default_rng(4),10,4),block_samples(x,np.random.default_rng(4),10,4))
    assert sharpe_hac_se(x)>0 and np.isfinite(sharpe(x))
def test_regression_identifies_factor():
    x=pd.DataFrame({'market':np.linspace(-.1,.1,50)})
    y=pd.Series(.003+1.2*x.market)
    fit=factor_regression(y,x)
    assert np.allclose(fit.params,[.003,1.2])
