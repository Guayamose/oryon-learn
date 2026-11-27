"""Mundo de bloques pequeño: semántica STRIPS y generación PDDL."""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

DOMAIN='''(define (domain tiny-blocks)
 (:requirements :strips :typing)
 (:types block)
 (:predicates (on ?x - block ?y - block) (ontable ?x - block)
              (clear ?x - block) (different ?x - block ?y - block))
 (:action stack :parameters (?x - block ?y - block)
  :precondition (and (ontable ?x) (clear ?x) (clear ?y) (different ?x ?y))
  :effect (and (not (ontable ?x)) (not (clear ?y)) (on ?x ?y)))
 (:action unstack :parameters (?x - block ?y - block)
  :precondition (and (on ?x ?y) (clear ?x))
  :effect (and (not (on ?x ?y)) (clear ?y) (ontable ?x))))'''

def instance(n):
    if not 2<=n<=8:raise ValueError('n outside 2..8')
    names=[chr(ord('a')+i) for i in range(n)]
    initial={('ontable',x) for x in names}|{('clear',x) for x in names}
    initial|={('different',x,y) for x in names for y in names if x!=y}
    goal={('on',names[i+1],names[i]) for i in range(n-1)}
    return names,initial,goal

def validate(n,plan):
    names,state,goal=instance(n);state=set(state)
    if not isinstance(plan,list):return {'valid':False,'error':'plan must be a list'}
    for i,action in enumerate(plan):
        if not isinstance(action,list) or len(action)!=3 or any(not isinstance(x,str) for x in action):
            return {'valid':False,'index':i,'error':'action must be [name,x,y]'}
        op,x,y=action
        if x not in names or y not in names or x==y:return {'valid':False,'index':i,'error':'invalid blocks'}
        if op=='stack':
            pre={('ontable',x),('clear',x),('clear',y),('different',x,y)}
            remove={('ontable',x),('clear',y)};add={('on',x,y)}
        elif op=='unstack':
            pre={('on',x,y),('clear',x)};remove={('on',x,y)};add={('clear',y),('ontable',x)}
        else:return {'valid':False,'index':i,'error':'unknown action'}
        missing=pre-state
        if missing:return {'valid':False,'index':i,'error':'missing preconditions','missing':sorted(missing)}
        state=(state-remove)|add
    missing=goal-state
    return {'valid':not missing,'index':len(plan),'error':'goal not reached' if missing else None,'missing':sorted(missing)}

def problem(n):
    names,initial,goal=instance(n)
    fmt=lambda facts:' '.join('('+' '.join(x)+')' for x in sorted(facts))
    return ('(define (problem tower) (:domain tiny-blocks) (:objects '+' '.join(names)+
            ' - block) (:init '+fmt(initial)+') (:goal (and '+fmt(goal)+')))')

def validate_problem(n,text):
    if not isinstance(text,str) or len(text)>12000:raise ValueError('invalid PDDL length')
    tokens=re.findall(r'\(|\)|[a-zA-Z0-9_:\-]+',text)
    if ''.join(tokens).lower()!=re.sub(r'\s+','',text).lower():raise ValueError('unexpected PDDL character')
    stack=[];root=None
    for token in tokens:
        if token=='(':
            new=[]
            if stack:stack[-1].append(new)
            elif root is None:root=new
            else:raise ValueError('multiple expressions')
            stack.append(new)
        elif token==')':
            if not stack:raise ValueError('unexpected close')
            stack.pop()
        else:
            if not stack:raise ValueError('token outside expression')
            stack[-1].append(token.lower())
    if stack or not isinstance(root,list) or not root or root[0]!='define':raise ValueError('invalid expression')
    sections={part[0]:part[1:] for part in root[1:] if isinstance(part,list) and part and isinstance(part[0],str)}
    if len(sections)!=len(root)-1 or set(sections)!={'problem',':domain',':objects',':init',':goal'}:
        raise ValueError('unexpected or duplicate PDDL sections')
    names,initial,goal=instance(n)
    if len(sections['problem'])!=1 or sections[':domain']!=['tiny-blocks']:
        raise ValueError('invalid problem or domain')
    objects=sections[':objects']
    if len(objects)!=len(names)+2 or objects[-2:]!=['-','block'] or set(objects[:-2])!=set(names):
        raise ValueError('objects differ from task')
    def facts(items):
        if any(not isinstance(item,list) or not all(isinstance(x,str) for x in item) for item in items):
            raise ValueError('invalid facts')
        pairs=[tuple(item) for item in items]
        if len(pairs)!=len(set(pairs)):raise ValueError('duplicate facts')
        return set(pairs)
    goal_expr=sections[':goal']
    if len(goal_expr)!=1 or not isinstance(goal_expr[0],list) or not goal_expr[0] or goal_expr[0][0]!='and':
        raise ValueError('invalid goal')
    if facts(sections[':init'])!=initial or facts(goal_expr[0][1:])!=goal:
        raise ValueError('PDDL initial state or goal differs from task')
    return True

def classical(n,python=sys.executable,pddl=None):
    text=problem(n) if pddl is None else pddl
    validate_problem(n,text)
    with tempfile.TemporaryDirectory(prefix='blocks-pddl-') as root:
        domain=Path(root)/'domain.pddl';problem_path=Path(root)/'problem.pddl'
        domain.write_text(DOMAIN,encoding='utf8');problem_path.write_text(text,encoding='utf8')
        run=subprocess.run([python,'-m','pyperplan','-s','bfs',str(domain),str(problem_path)],
                           capture_output=True,text=True,timeout=120)
        if run.returncode:raise RuntimeError('planner failed: '+run.stderr[-1000:])
        path=Path(str(problem_path)+'.soln')
        if not path.exists():raise RuntimeError('planner produced no plan')
        actions=[]
        for line in path.read_text(encoding='utf8').splitlines():
            match=re.fullmatch(r'\((stack|unstack) ([a-z]) ([a-z])\)',line.strip())
            if not match:raise ValueError('unexpected planner action')
            actions.append(list(match.groups()))
        check=validate(n,actions)
        if not check['valid']:raise ValueError('planner output failed independent validation')
        return {'n':n,'plan':actions,'validator':check}
