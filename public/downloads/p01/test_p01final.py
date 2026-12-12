import numpy as np
import pandas as pd
from p01final import triple_barrier,features
def test_barrier_first_hit_and_timeout():
    c=[100,103,97,100,100];o=[100,100,100,100,100];v=[.02]*5
    y,end,why=triple_barrier(c,o,v,1,1,2)
    assert (y[0],end[0],why[0])==(1,1,'beneficio')
    assert (y[1],end[1],why[1])==(-1,2,'stop')
    assert np.isnan(y[-1])
def test_barrier_price_levels_and_interior():
    o=[200.,200.];v=[.015,.015]
    for close,expected in [(203.,(1,1,'beneficio')),(197.,(-1,1,'stop')),
                           (202.999,(0,1,'horizonte')),(197.001,(0,1,'horizonte'))]:
        y,end,why=triple_barrier([200.,close],o,v,1,1,1)
        assert (y[0],end[0],why[0])==expected
    upper=200.*(1+.015);lower=200.*(1-.015)
    for close,expected in [(upper,1),(lower,-1),(np.nextafter(upper,-np.inf),0),(np.nextafter(lower,np.inf),0)]:
        y,_,_=triple_barrier([200.,close],o,v,1,1,1)
        assert y[0]==expected
    y,_,_=triple_barrier([200.,200.],o,[1e-20,1e-20],1,1,1)
    assert y[0]==1  # coincident floating-point levels: upper is checked first
def test_features_are_causal():
    idx=pd.date_range('2020-01-01',periods=40)
    frame=pd.DataFrame({'close':np.arange(40)+100.,'dollar_volume':np.arange(40)+1.},index=idx)
    a=features(frame);frame.iloc[30,0]*=2;b=features(frame)
    assert a.iloc[:30].equals(b.iloc[:30])
