import numpy as np
import pandas as pd
import pytest
from p01vector import backtest,momentum_weights,past_unchanged

def test_retraso_y_costes():
    w=pd.DataFrame([[1.,0.],[0.,1.],[0.,0.]],columns=["A","B"])
    r=pd.DataFrame([[.1,.2],[.03,.04],[.05,-.02]],columns=w.columns)
    net,turn,pos=backtest(w,r,10)
    assert np.allclose(turn,[0,1,2])
    assert np.allclose(net,[0,.029,-.022])
    assert np.allclose(pos.to_numpy(),[[0,0],[1,0],[0,1]])

def test_alineacion_y_datos_ausentes():
    w=pd.DataFrame([[1.],[0.]],columns=["A"])
    with pytest.raises(ValueError): backtest(w,pd.DataFrame([[0.],[np.nan]],columns=["A"]))
    with pytest.raises(ValueError): backtest(w,pd.DataFrame([[0.],[0.]],columns=["B"]))

def test_perturbacion_detecta_fuga():
    r=pd.DataFrame({"A":[.01,-.02,.03,-.04,.05,-.06,.07]})
    señal=lambda x:-x
    assert past_unchanged(señal,r,3,lag=1)
    assert not past_unchanged(señal,r,3,lag=0)

def test_momentum_respeta_universo():
    cols=[str(i) for i in range(20)]
    x=pd.DataFrame([np.arange(1,21,dtype=float)*(1+.01*t*np.arange(20)) for t in range(7)],columns=cols)
    eligible=pd.DataFrame(True,index=x.index,columns=cols); eligible.loc[6,"19"]=False
    w=momentum_weights(x,eligible,lookback=4,skip=1)
    assert w.loc[6,"19"]==0
    assert np.isclose(w.loc[6].sum(),0)
    assert np.isclose(w.loc[6].abs().sum(),1)
