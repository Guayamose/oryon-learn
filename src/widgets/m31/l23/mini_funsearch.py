"""Búsqueda didáctica de expresiones acotadas para empaquetado en línea.

No ejecuta Python generado. Los árboles solo permiten +, -, *, r, x y
constantes. Las instancias reservadas no participan en selección.
"""
import ast
import math
import random
import statistics

OPS = ('+', '-', '*')
LEAVES = ('r', 'x', -1., 0., .5, 1.)


def size(tree):
    return 1 if not isinstance(tree, tuple) else 1 + size(tree[1]) + size(tree[2])


def depth(tree):
    return 1 if not isinstance(tree, tuple) else 1 + max(depth(tree[1]), depth(tree[2]))


def score(tree, r, x):
    if tree == 'r': return r
    if tree == 'x': return x
    if isinstance(tree, (int, float)): return float(tree)
    op, a, b = tree
    left, right = score(a, r, x), score(b, r, x)
    return left + right if op == '+' else left - right if op == '-' else left * right


def parse_expression(source):
    """Analiza sin eval/exec, limita longitud, nodos y profundidad."""
    if len(source) > 200: raise ValueError('Expresión demasiado larga')
    root = ast.parse(source, mode='eval')
    if sum(1 for _ in ast.walk(root)) > 64: raise ValueError('Demasiados nodos')
    def convert(node):
        if isinstance(node, ast.Name) and node.id in ('r', 'x'): return node.id
        if isinstance(node, ast.Constant) and type(node.value) in (int, float) and abs(node.value) <= 10:
            return float(node.value)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            return ('-', 0., convert(node.operand))
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub, ast.Mult)):
            op = '+' if isinstance(node.op, ast.Add) else '-' if isinstance(node.op, ast.Sub) else '*'
            return (op, convert(node.left), convert(node.right))
        raise ValueError('Solo r, x, constantes y operaciones +, -, *')
    tree = convert(root.body)
    if size(tree) > 31 or depth(tree) > 6: raise ValueError('Árbol demasiado complejo')
    return tree


def pack(items, tree=None, baseline=None):
    if len(items) > 200 or any(not math.isfinite(x) or not 0 < x <= 1 for x in items):
        raise ValueError('Tamaños deben estar en (0, 1], máximo 200 objetos')
    bins = []
    for x in items:
        valid = [i for i, r in enumerate(bins) if r + 1e-12 >= x]
        if not valid:
            bins.append(1-x)
            continue
        if baseline == 'first': index = valid[0]
        elif baseline == 'best': index = min(valid, key=lambda i: bins[i]-x)
        else: index = max(valid, key=lambda i: score(tree, bins[i], x))
        bins[index] -= x
    return len(bins)


def excess(tree, instances, baseline=None):
    if not instances: raise ValueError('Se requieren instancias')
    gaps = []
    for items in instances:
        lower = math.ceil(sum(items)-1e-12)
        if lower == 0: raise ValueError('Instancia vacía')
        gaps.append(pack(items, tree, baseline)-lower)
    return statistics.mean(gaps)


def random_tree(rng, remaining=2):
    if remaining == 0 or rng.random() < .35: return rng.choice(LEAVES)
    return (rng.choice(OPS), random_tree(rng, remaining-1), random_tree(rng, remaining-1))


def mutate(tree, rng):
    if not isinstance(tree, tuple) or rng.random() < .3: return random_tree(rng, 2)
    op, a, b = tree
    candidate = (op, mutate(a, rng), b) if rng.random() < .5 else (op, a, mutate(b, rng))
    return candidate if size(candidate) <= 31 and depth(candidate) <= 6 else tree


def evolve(train, seed=23, islands=2, population=8, generations=10):
    """Selección por entrenamiento; reserva solo para evaluación posterior."""
    rng = random.Random(seed)
    groups = [[random_tree(rng) for _ in range(population)] for _ in range(islands)]
    calls = 0
    for _ in range(generations):
        for k, group in enumerate(groups):
            ranked = sorted(group, key=lambda t: excess(t, train)); calls += len(group)
            elite = ranked[:2]
            groups[k] = elite + [mutate(rng.choice(elite), rng) for _ in range(population-2)]
    all_trees = [tree for group in groups for tree in group]
    best = min(all_trees, key=lambda tree: excess(tree, train)); calls += len(all_trees)
    return best, calls


def make_instances(seed, n, length, lo, hi):
    rng = random.Random(seed)
    return [[rng.uniform(lo, hi) for _ in range(length)] for _ in range(n)]
