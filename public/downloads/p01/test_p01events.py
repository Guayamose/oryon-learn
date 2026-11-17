import math
import numpy as np
import pandas as pd
from hypothesis import given,settings,strategies as st
from p01events import Queue,Portfolio,Order,execute,cancel,rebalance,Engine
from p01vector import backtest

def test_queue_stable():
    q=Queue()
    q.push(1,2,'order',None);q.push(1,1,'market',None);q.push(1,2,'order2',None)
    assert [q.pop().kind for _ in range(3)]==['market','order','order2']

def test_order_partial_limit_and_cancel():
    b={'open':101.,'high':102.,'low':98.,'close':100.}
    o=Order('A',10,'limit',99)
    assert execute(o,b,4)==(4,99) and o.status=='partial' and o.remaining==6
    cancel(o); assert execute(o,b,10) is None and o.status=='cancelled'
    better=Order('A',1,'limit',102)
    assert execute(better,b)==(1,101)

def test_engine_shared_capacity_and_short_dividend():
    p=Portfolio(1000); engine=Engine(p)
    first=Order('A',4); second=Order('A',-3)
    engine.schedule(0,0,'order',first);engine.schedule(0,0,'order',second)
    engine.schedule(1,0,'bar',('A',{'open':100.,'high':101.,'low':99.,'close':100.},5))
    engine.schedule(2,0,'bar',('A',{'open':100.,'high':101.,'low':99.,'close':100.},5))
    engine.schedule(3,0,'dividend',('A',2.));engine.run()
    assert first.status=='filled' and second.status=='filled'
    assert p.positions['A']==1 and p.dividends==2
    p.fill('A',-3,100);p.dividend('A',2.)
    assert p.positions['A']==-2 and p.dividends==-2

def test_market_signal_order_then_later_fill():
    p=Portfolio(1000); engine=Engine(p)
    engine.schedule(0,0,'market',('A',100))
    engine.schedule(0,1,'signal',lambda marks,p:[Order('A',2)] if marks['A']==100 else [])
    engine.schedule(1,0,'bar',('A',{'open':101.,'high':102.,'low':99.,'close':100.},10))
    engine.run()
    assert [kind for _,_,kind in engine.trace]==['market','signal','order','bar']
    assert p.positions['A']==2 and p.cash==798

@settings(max_examples=1000,deadline=None,derandomize=True)
@given(st.lists(st.tuples(st.integers(-10,10),st.integers(1,200),st.integers(0,5)),min_size=1,max_size=30))
def test_accounting_invariant(orders):
    p=Portfolio(1000)
    for qty,price,fee in orders:
        p.fill('A',qty,price,fee)
        p.dividend('A',.01)
        nav=p.nav({'A':price})
        identity=1000+p.realized+p.unrealized({'A':price})-p.fees+p.dividends
        assert math.isclose(nav,identity,rel_tol=1e-12,abs_tol=1e-8)

def test_equivalence_with_vector():
    rng=np.random.default_rng(32)
    prices=np.exp(np.cumsum(rng.normal(0,.01,(81,3)),axis=0))*100
    ret=prices[1:]/prices[:-1]-1
    signal=rng.uniform(-.3,.3,(80,3))
    cols=list('ABC')
    w=pd.DataFrame(signal,columns=cols);r=pd.DataFrame(ret,columns=cols)
    net,_,positions=backtest(w,r,0)
    vector=np.r_[1,np.cumprod(1+net.to_numpy())]
    p=Portfolio(1);event=[1.]
    for t in range(80):
        marks=dict(zip(cols,prices[t]))
        rebalance(p,dict(zip(cols,positions.iloc[t])),marks)
        event.append(p.nav(dict(zip(cols,prices[t+1]))))
    diff=np.max(np.abs(vector-np.array(event)))
    print('Diferencia máxima de capital:',diff)
    assert diff<1e-10
