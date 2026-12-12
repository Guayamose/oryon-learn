"""Pruebas de sensibilidad, separación y aciclicidad."""
import numpy as np
import networkx as nx
import sensemakr
from discovery import partial_pvalue,pc,pc_skeleton,notears
from unittest.mock import patch
from sensitivity import robustness_value,adjusted_estimate,evalue

for t,df in [(3.2,120),(1.2,2000)]:
    rv=robustness_value(t,df)
    ref=float(sensemakr.robustness_value(t_statistic=float(t),dof=df,q=1,alpha=1.0).iloc[0])
    assert abs(rv-ref)<1e-10
    assert abs(adjusted_estimate(t,1,df,rv,rv))<1e-9
assert abs(evalue(1.8)-3)<1e-12 and abs(evalue(.5)-evalue(2))<1e-12
small=np.array([[0.,0.],[1.,2.],[2.,1.]])
assert partial_pvalue(small,0,1,()) is None
trace=[];adj,seps=pc_skeleton(small,trace=trace)
assert adj[0,1] and not seps and trace[1]['inconclusive']
with patch('discovery.partial_pvalue',return_value=.9):
    adj,seps=pc_skeleton(small)
    assert not adj[0,1] and (0,1) in seps
with patch('discovery.partial_pvalue',return_value=.01):
    adj,seps=pc_skeleton(small)
    assert adj[0,1] and not seps
rng=np.random.default_rng(400);n=5000
a=rng.normal(size=n);b=rng.normal(size=n);c=.9*a+.9*b+rng.normal(scale=.4,size=n)
X=np.column_stack([a,b,c]);assert partial_pvalue(X,0,1,())>.001
assert partial_pvalue(X,0,1,(2,))<1e-10
graph,adj,_=pc(X,alpha=.001)
assert not adj[0,1] and adj[0,2] and adj[1,2]
assert graph[0,2] and not graph[2,0] and graph[1,2] and not graph[2,1]
W,info=notears((X-X.mean(axis=0))/X.std(axis=0),l1=.05)
assert nx.is_directed_acyclic_graph(nx.from_numpy_array(W,create_using=nx.DiGraph))
assert info['h_before_threshold']<1e-6
print('Valor de robustez, E-value, colisionador PC y aciclicidad: pasan')
