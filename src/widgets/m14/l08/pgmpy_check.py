"""Ejecutar localmente después de structure.py: comparación con pgmpy."""
import pandas as pd
from pgmpy.estimators import HillClimbSearch, BIC, BDeu
from pgmpy.base import DAG

data=sample_asia(1000,seed=1)
frame=pd.DataFrame(data,columns=ASIA_NAMES)
states={name:[0,1] for name in ASIA_NAMES}
own_bic=scorer(data,[2]*8,'bic')
own_bdeu=scorer(data,[2]*8,'bdeu',1.)
scores=(('bic',BIC(frame,state_names=states),own_bic),
        ('bdeu',BDeu(frame,state_names=states,equivalent_sample_size=1),own_bdeu))
for name,library,own in scores:
    differences=[]
    for node,ps in enumerate(ASIA_PARENTS):
        differences.append(abs(library.local_score(ASIA_NAMES[node],
                            [ASIA_NAMES[p] for p in ps])-own(node,ps)))
    learned=HillClimbSearch(frame,state_names=states).estimate(
        scoring_method=library,max_indegree=3,tabu_length=0,
        epsilon=1e-10,show_progress=False)
    parents=tuple(tuple(sorted(ASIA_NAMES.index(p) for p in learned.predecessors(n)))
                  for n in ASIA_NAMES)
    mine,trace=hill_climb(data,[2]*8,name,ess=1.,max_parents=3)
    dag=DAG();dag.add_nodes_from(ASIA_NAMES)
    dag.add_edges_from((ASIA_NAMES[p],ASIA_NAMES[v]) for v,ps in enumerate(mine) for p in ps)
    print(name,'max family error',max(differences),
          'own/library score',library.score(dag),library.score(learned),
          'own/library SHD',shd(mine,ASIA_PARENTS),shd(parents,ASIA_PARENTS))
    assert max(differences)<1e-8
