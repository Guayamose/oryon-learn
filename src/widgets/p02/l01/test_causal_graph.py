import itertools
import networkx as nx
from causal_graph import d_separated, minimal_backdoor_sets

graphs = [nx.DiGraph([('X','M'),('M','Y')]), nx.DiGraph([('X','C'),('Y','C'),('C','D')]),
          nx.DiGraph([('Z','X'),('Z','Y'),('X','M'),('M','Y'),('X','Y'),('X','C'),('Y','C')])]
for graph in graphs:
    nodes = list(graph)
    for x,y in itertools.permutations(nodes,2):
        rest = [v for v in nodes if v not in (x,y)]
        for k in range(len(rest)+1):
            for z in itertools.combinations(rest,k):
                assert d_separated(graph,{x},{y},z) == nx.is_d_separator(graph,{x},{y},set(z)), (x,y,z)
assert minimal_backdoor_sets(graphs[2], 'X', 'Y', graphs[2].nodes) == [('Z',)]
assert d_separated(graphs[1], {'X'}, {'Y'}, set())
assert not d_separated(graphs[1], {'X'}, {'Y'}, {'D'})
print('D-separación coincide con NetworkX; ajuste mínimo: Z; descendiente abre colisionador')
