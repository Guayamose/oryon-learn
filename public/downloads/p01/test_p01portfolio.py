import numpy as np
from sklearn.covariance import ledoit_wolf
from p01portfolio import ledoit_wolf_identity,minvar,risk_parity,constrained,ewma_weights
def test_shrinkage_agrees_sklearn():
    x=np.random.default_rng(7).normal(size=(60,8))
    ours,a=ledoit_wolf_identity(x);ref,b=ledoit_wolf(x)
    assert np.allclose(ours,ref,atol=1e-12) and np.isclose(a,b,atol=1e-12)
def test_minvar_and_risk_contributions():
    c=np.diag([.04,.09,.16]); w=minvar(c);assert np.isclose(w.sum(),1)
    rp=risk_parity(c); contrib=rp*(c@rp);assert np.max(contrib)-np.min(contrib)<1e-6
def test_constraints():
    c=np.eye(6);mu=np.array([.2,-.1,.1,-.2,.15,-.15])
    beta=np.ones(6);sector=np.array([1,1,1,-1,-1,-1])
    w=constrained(mu,c,np.zeros(6),beta,sector,risk_aversion=.05,turnover_penalty=0)
    assert abs(w.sum())<1e-6 and abs(sector@w)<1e-6 and np.max(abs(w))<=.250001 and np.abs(w).sum()<=1.000001
def test_ewma_is_causal():
    a=np.ones(10)*.01;b=a.copy();b[5]=.5
    assert np.allclose(ewma_weights(a)[:6],ewma_weights(b)[:6])
    assert ewma_weights(a)[6]!=ewma_weights(b)[6]
