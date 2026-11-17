"""D-separación por grafo ancestral moralizado y puerta trasera clásica."""
from itertools import combinations
import networkx as nx


def d_separated(graph, x, y, conditioned=()):
    x, y, conditioned = set(x), set(y), set(conditioned)
    if not nx.is_directed_acyclic_graph(graph):
        raise ValueError('Se requiere un DAG')
    if not x or not y or not (x | y | conditioned) <= set(graph.nodes) or x & y or x & conditioned or y & conditioned:
        raise ValueError('Nodos desconocidos, conjuntos vacíos o solapados')
    relevant = x | y | conditioned
    for node in tuple(relevant):
        relevant |= nx.ancestors(graph, node)
    ancestral = graph.subgraph(relevant)
    moral = nx.Graph()
    moral.add_nodes_from(relevant)
    moral.add_edges_from(ancestral.edges)
    for node in ancestral:
        moral.add_edges_from(combinations(ancestral.predecessors(node), 2))
    moral.remove_nodes_from(conditioned)
    return not any(nx.has_path(moral, a, b) for a in x for b in y)


def minimal_backdoor_sets(graph, treatment, outcome, observed):
    """Criterio clásico: no descendientes de T y separación en G sin aristas salientes de T."""
    if treatment == outcome or treatment not in graph or outcome not in graph:
        raise ValueError('Tratamiento y resultado deben ser nodos distintos')
    if not nx.is_directed_acyclic_graph(graph): raise ValueError('Se requiere un DAG')
    observed = set(observed)
    if not observed <= set(graph): raise ValueError('Variables observadas desconocidas')
    candidates = sorted(observed - {treatment, outcome} - nx.descendants(graph, treatment))
    backdoor = graph.copy()
    backdoor.remove_edges_from(list(backdoor.out_edges(treatment)))
    minimal = []
    for k in range(len(candidates)+1):
        for subset in combinations(candidates, k):
            if any(set(previous) <= set(subset) for previous in minimal): continue
            if d_separated(backdoor, {treatment}, {outcome}, subset): minimal.append(subset)
    return minimal
