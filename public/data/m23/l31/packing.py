"""Empaquetado en línea con prioridad declarativa y evaluador restringido."""
import ast
import math
from random import Random


def compile_priority(source):
    """Solo expresiones con item, remaining y aritmética; nunca ejecuta Python."""
    tree = ast.parse(source, mode='eval')
    if sum(1 for _ in ast.walk(tree)) > 40:
        raise ValueError('expression too large')
    allowed=(ast.Expression,ast.BinOp,ast.UnaryOp,ast.Add,ast.Sub,ast.Mult,ast.Div,
             ast.USub,ast.Name,ast.Load,ast.Constant)
    for node in ast.walk(tree):
        if not isinstance(node,allowed): raise ValueError('node not allowed')
        if isinstance(node,ast.Name) and node.id not in ('item','remaining'):
            raise ValueError('name not allowed')
        if isinstance(node,ast.Constant):
            if type(node.value) not in (int,float) or abs(node.value)>1e9:
                raise ValueError('constant not allowed')
            if not math.isfinite(node.value): raise ValueError('constant not finite')
    def evaluate(node, item, remaining):
        if isinstance(node, ast.Constant) and type(node.value) in (int,float):
            value = float(node.value)
        elif isinstance(node, ast.Name) and node.id in ('item','remaining'):
            value = item if node.id == 'item' else remaining
        elif isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            value = -evaluate(node.operand, item, remaining)
        elif isinstance(node, ast.BinOp):
            a,b = evaluate(node.left,item,remaining),evaluate(node.right,item,remaining)
            if isinstance(node.op,ast.Add): value = a+b
            elif isinstance(node.op,ast.Sub): value = a-b
            elif isinstance(node.op,ast.Mult): value = a*b
            elif isinstance(node.op,ast.Div): value = a/b
            else: raise ValueError('operator not allowed')
        else:
            raise ValueError('node not allowed')
        if not math.isfinite(value) or abs(value)>1e9:
            raise ValueError('value out of bounds')
        return value
    return lambda item,remaining:evaluate(tree.body,item,remaining)


def pack(items, priority):
    """Elige el máximo entre recipientes donde cabe; capacidad 1."""
    bins=[]
    for item in items:
        if not 0 < item <= 1:
            raise ValueError('items must be in (0, 1]')
        feasible=[i for i,space in enumerate(bins) if item <= space + 1e-12]
        if feasible:
            i=max(feasible,key=lambda j:(priority(item,bins[j]),-j))
            bins[i]-=item
        else:
            bins.append(1-item)
    return len(bins)


def make_instances(seed, number=20, length=100):
    random=Random(seed)
    return [[random.randint(1,99)/100 for _ in range(length)] for _ in range(number)]


def score(source, instances):
    priority=compile_priority(source)
    return sum(pack(items,priority) for items in instances)/len(instances)
