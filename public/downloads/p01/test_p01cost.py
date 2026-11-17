import numpy as np
from p01cost import impact,trade_cost,corwin_schultz,no_trade_band,vector_cost,event_cost
from p01events import Portfolio
def test_impact_and_zero():
    assert np.isclose(impact(.02,5,100,1),.02*np.sqrt(.05))
    assert trade_cost(0,100,.02,.001,2,1,1)==0
def test_spread_and_gaps():
    out=corwin_schultz([101,103,104],[99,101,100],[100,102,102])
    assert np.isnan(out.iloc[0]) and np.all(out.iloc[1:]>=0)
def test_band_does_not_move_inside():
    assert no_trade_band(.55,.5,.1)==.5 and no_trade_band(.7,.5,.1)==.7
def test_two_motor_costs_agree():
    w=np.array([.5,-.2,0.]); r=np.zeros(3); capital=1000.; price=100.
    net,costs,pos=vector_cost(w,r,capital,1e6,.02,.001,2,1,.5)
    p=Portfolio(capital)
    for target in pos:
        delta=(target*capital/price)-p.positions.get('A',0)
        event_cost(p,'A',delta,price,1e6,.02,.001,2,1,.5)
    assert np.isclose(p.fees,costs.sum()*capital)
    assert np.isclose(p.nav({'A':price}),capital*(1+net.sum()))
