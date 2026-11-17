"""Convertir a CPDAG con causal-learn y contrastar el esqueleto PC."""
import numpy as np
from causallearn.graph.GraphNode import GraphNode
from causallearn.graph.Dag import Dag
from causallearn.utils.DAG2CPDAG import dag2cpdag
from causallearn.search.ConstraintBased.PC import pc as reference_pc
from discovery import pc,shd_mixed

def decode(graph):
    matrix=graph.graph;d=len(matrix);out=np.zeros((d,d),int)
    for i in range(d):
        for j in range(i+1,d):
            left,right=matrix[i,j],matrix[j,i]
            if left==-1 and right==-1:out[i,j]=out[j,i]=1
            elif left==-1 and right==1:out[i,j]=1
            elif left==1 and right==-1:out[j,i]=1
            elif left==1 and right==1:out[i,j]=out[j,i]=2
            elif left!=0 or right!=0:raise ValueError('Extremos de grafo no admitidos')
    return out

def cpdag_of_dag(W):
    W=np.asarray(W);nodes=[GraphNode(f'X{i+1}') for i in range(len(W))];dag=Dag(nodes)
    for i,j in zip(*np.where(W!=0)):dag.add_directed_edge(nodes[int(i)],nodes[int(j)])
    return decode(dag2cpdag(dag))

def compare_pc(X,truth,alpha=.05):
    own,adj,_=pc(X,alpha)
    ref=reference_pc(X,alpha=alpha,indep_test='fisherz',stable=True,uc_rule=0,show_progress=False,verbose=False)
    reference=decode(ref.G)
    skel_ref=(reference+reference.T)>0
    return {'cpdag_shd':shd_mixed(own,truth),'reference_cpdag_shd':shd_mixed(reference,truth),
            'reference_conflicts':int(np.sum(np.triu(reference==2,1))),
            'skeleton_disagreements':int(np.sum(np.triu(adj!=skel_ref,1))),'own':own,'reference':reference}
