"""Countdown reproducible: tareas disjuntas y verificador racional sin eval."""
import ast
from collections import Counter
from fractions import Fraction
import random
import re

def evaluate_expression(expression,numbers):
    try: tree=ast.parse(expression.strip(),mode='eval')
    except SyntaxError:return None
    used=[]
    def walk(node):
        if isinstance(node,ast.Constant) and type(node.value) is int:
            used.append(node.value)
            return Fraction(node.value)
        if isinstance(node,ast.BinOp):
            a=walk(node.left);b=walk(node.right)
            if isinstance(node.op,ast.Add):return a+b
            if isinstance(node.op,ast.Sub):return a-b
            if isinstance(node.op,ast.Mult):return a*b
            if isinstance(node.op,ast.Div):return a/b
        raise ValueError('operación fuera de la gramática')
    try:
        value=walk(tree.body)
        return value if Counter(used)==Counter(numbers) else None
    except (ValueError,ZeroDivisionError,OverflowError,RecursionError):return None

def rewards(text,numbers,target):
    # La forma completa exige una sección de pensamiento y una de respuesta.
    match=re.fullmatch(r'\s*<think>(.*?)</think>\s*<answer>\s*(.*?)\s*</answer>\s*',text,re.S)
    if not match:return {'format':0,'correct':0,'value':None}
    value=evaluate_expression(match.group(2),numbers)
    return {'format':1,'correct':int(value==target) if value is not None else 0,
            'value':str(value) if value is not None else None}

def make_tasks(train_count=300,test_count=200,seed=2309):
    randomizer=random.Random(seed);tasks=[];seen=set()
    while len(tasks)<train_count+test_count:
        numbers=[randomizer.randint(1,9) for _ in range(4)]
        terms=[(Fraction(n),str(n)) for n in numbers]
        while len(terms)>1:
            i,j=sorted(randomizer.sample(range(len(terms)),2),reverse=True)
            a,ea=terms.pop(i);b,eb=terms.pop(j)
            choices=[(a+b,f'({ea}+{eb})'),(a-b,f'({ea}-{eb})'),(a*b,f'({ea}*{eb})')]
            if b:choices.append((a/b,f'({ea}/{eb})'))
            terms.append(randomizer.choice(choices))
        target,solution=terms[0]
        if target.denominator!=1 or not 1<=target<=100:continue
        key=(tuple(sorted(numbers)),int(target))
        if key in seen:continue
        seen.add(key)
        assert evaluate_expression(solution,numbers)==target
        tasks.append({'numbers':numbers,'target':int(target),'witness':solution})
    return tasks[:train_count],tasks[train_count:]

def question(task):
    return ('Use each number exactly once with +, -, * or / to reach the target. '
            'Write a reasoning section <think>...</think> and put only the arithmetic expression '
            'inside <answer>...</answer>. Numbers: '+', '.join(map(str,task['numbers']))+
            '. Target: '+str(task['target'])+'.')

if __name__=='__main__':
    train,test=make_tasks()
    assert len(train)==300 and len(test)==200
    assert rewards('<think>ok</think><answer>(3+1)*(6-2)</answer>',[3,1,6,2],16)['correct']==1
    assert rewards('<think>ok</think><answer>4*4</answer>',[3,1,6,2],16)['correct']==0
    assert rewards('<think>ok</think><answer>1/0+2+3</answer>',[1,0,2,3],16)['correct']==0
    assert rewards('16',[3,1,6,2],16)['format']==0
    print('300 train y 200 test, todos únicos, generados con testigo; verificador: pruebas básicas OK')
