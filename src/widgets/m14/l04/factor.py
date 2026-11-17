"""Factores tabulares con ejes nombrados e inferencia exacta discreta."""
from itertools import product
import numpy as np


class Factor:
    def __init__(self, scope, values):
        self.scope = tuple(scope)
        self.values = np.asarray(values, dtype=float)
        if len(set(self.scope)) != len(self.scope) or self.values.ndim != len(self.scope):
            raise ValueError('cada eje debe tener un nombre distinto')
        if not np.all(np.isfinite(self.values)) or np.any(self.values < 0):
            raise ValueError('los factores deben ser finitos y no negativos')

    def restrict(self, variable, value):
        if variable not in self.scope:
            return self
        axis = self.scope.index(variable)
        if not isinstance(value, (int, np.integer)) or not 0 <= value < self.values.shape[axis]:
            raise ValueError('valor de evidencia fuera del dominio')
        scope = self.scope[:axis] + self.scope[axis+1:]
        return Factor(scope, np.take(self.values, value, axis=axis))

    def __mul__(self, other):
        union = self.scope + tuple(v for v in other.scope if v not in self.scope)
        for v in set(self.scope) & set(other.scope):
            if self.values.shape[self.scope.index(v)] != other.values.shape[other.scope.index(v)]:
                raise ValueError('cardinalidades incompatibles')
        def align(factor):
            ordered = [v for v in union if v in factor.scope]
            axes = [factor.scope.index(v) for v in ordered]
            data = np.transpose(factor.values, axes) if axes else factor.values
            shape = [factor.values.shape[factor.scope.index(v)] if v in factor.scope else 1 for v in union]
            return data.reshape(shape)
        return Factor(union, align(self) * align(other))

    def sum_out(self, variable):
        if variable not in self.scope:
            return self
        axis = self.scope.index(variable)
        return Factor(self.scope[:axis] + self.scope[axis+1:], self.values.sum(axis=axis))

    def reorder(self, order):
        order = tuple(order)
        if set(order) != set(self.scope) or len(order) != len(self.scope):
            raise ValueError('orden incompatible')
        return Factor(order, np.transpose(self.values, [self.scope.index(v) for v in order]))


def factor_graph(factors):
    graph = {v: set() for factor in factors for v in factor.scope}
    for factor in factors:
        for v in factor.scope:
            graph[v].update(set(factor.scope) - {v})
    return graph


def min_fill_order(graph, candidates=None):
    """Ordena candidatos; el ancho incluye vecinos retenidos en la consulta."""
    graph = {v: set(neighbors) for v, neighbors in graph.items()}
    if any(v in ns or any(u not in graph or v not in graph[u] for u in ns) for v, ns in graph.items()):
        raise ValueError('se requiere un grafo simple no dirigido')
    remaining = set(graph) if candidates is None else set(candidates)
    if not remaining <= set(graph):
        raise ValueError('candidato ausente del grafo')
    order, width = [], 0
    while remaining:
        def score(v):
            ns = list(graph[v])
            missing = sum(b not in graph[a] for i, a in enumerate(ns) for b in ns[i+1:])
            return missing, len(ns), str(v)
        v = min(remaining, key=score)
        neighbors = list(graph[v])
        width = max(width, len(neighbors))
        for a in neighbors:
            graph[a].update(set(neighbors) - {a})
            graph[a].discard(v)
        del graph[v]
        remaining.remove(v)
        order.append(v)
    return order, width


def variable_elimination(factors, query, evidence=None):
    evidence = {} if evidence is None else dict(evidence)
    query = tuple(query)
    if not factors:
        raise ValueError('se requiere al menos un factor')
    sizes = {}
    for factor in factors:
        for variable, size in zip(factor.scope, factor.values.shape):
            if variable in sizes and sizes[variable] != size:
                raise ValueError('cardinalidades incompatibles')
            sizes[variable] = size
    graph0 = factor_graph(factors)
    if len(set(query)) != len(query) or not set(query) <= set(graph0) or set(query) & set(evidence):
        raise ValueError('consulta y evidencia deben ser variables distintas del modelo')
    if not set(evidence) <= set(graph0):
        raise ValueError('evidencia ajena al modelo')
    reduced = list(factors)
    for variable, value in evidence.items():
        reduced = [factor.restrict(variable, value) for factor in reduced]
    graph = factor_graph(reduced)
    order, width = min_fill_order(graph, set(graph) - set(query))
    for variable in order:
        bucket = [factor for factor in reduced if variable in factor.scope]
        reduced = [factor for factor in reduced if variable not in factor.scope]
        joint = bucket[0]
        for factor in bucket[1:]:
            joint = joint * factor
        reduced.append(joint.sum_out(variable))
    joint = reduced[0]
    for factor in reduced[1:]:
        joint = joint * factor
    result = joint.reorder(query)
    evidence_weight = result.values.sum()
    if evidence_weight <= 0:
        raise ValueError('evidencia con peso cero')
    return Factor(query, result.values / evidence_weight), evidence_weight, order, width


def exhaustive(factors, query, evidence=None):
    evidence = {} if evidence is None else dict(evidence)
    sizes = {}
    for factor in factors:
        for variable, size in zip(factor.scope, factor.values.shape):
            if variable in sizes and sizes[variable] != size:
                raise ValueError('cardinalidades incompatibles')
            sizes[variable] = size
    variables = tuple(sizes)
    out = np.zeros(tuple(sizes[v] for v in query))
    for values in product(*(range(sizes[v]) for v in variables)):
        state = dict(zip(variables, values))
        if any(state[v] != x for v, x in evidence.items()):
            continue
        weight = np.prod([factor.values[tuple(state[v] for v in factor.scope)] for factor in factors])
        out[tuple(state[v] for v in query)] += weight
    if out.sum() <= 0:
        raise ValueError('evidencia con peso cero')
    return out/out.sum(), out.sum()
