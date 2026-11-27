"""Entorno aritmético multiturno sin eval ni efectos externos."""
import json
from random import Random


def parse(text):
    def unique(items):
        obj={}
        for key,value in items:
            if key in obj: raise ValueError('duplicate key')
            obj[key]=value
        return obj
    if not isinstance(text,str) or len(text)>512: raise ValueError('invalid output')
    try: value=json.loads(text,object_pairs_hook=unique)
    except (ValueError,TypeError) as exc: raise ValueError('invalid JSON') from exc
    if not isinstance(value,dict): raise ValueError('expected object')
    return value


def tasks(count,seed):
    if not isinstance(count,int) or not 0<=count<=1999*2000//2: raise ValueError('invalid task count')
    rng=Random(seed); result=[]; seen=set()
    while len(result)<count:
        a,b=rng.randint(-999,999),rng.randint(-999,999)
        pair=tuple(sorted((a,b)))
        if pair in seen: continue
        seen.add(pair)
        result.append({'id':f'{pair[0]}:{pair[1]}','a':a,'b':b,'answer':a+b,
                       'prompt':f'Use the add tool to add {a} and {b}, then return the result.'})
    return result


def split_tasks(train=512,validation=64,test=64,seed=3030):
    all_tasks=tasks(train+validation+test,seed)
    return all_tasks[:train],all_tasks[train:train+validation],all_tasks[train+validation:]


def tool_step(text):
    action=parse(text)
    if set(action)!={'tool','a','b'} or action['tool']!='add': raise ValueError('invalid tool call')
    a,b=action['a'],action['b']
    if type(a) is not int or type(b) is not int or max(abs(a),abs(b))>9999:
        raise ValueError('arguments must be bounded integers')
    return str(a+b)


def final_step(text, task, used_tool):
    try:
        answer=parse(text)
        return int(used_tool and set(answer)=={'final'} and type(answer['final']) is int
                   and answer['final']==task['answer'])
    except ValueError:
        return 0


def episode(task,agent):
    """agent(messages)->text; error y observación son turnos del entorno."""
    messages=[{'role':'user','content':task['prompt']+' First emit JSON {"tool":"add","a":INTEGER,"b":INTEGER}.'}]
    first=agent(messages)
    try:
        observation=tool_step(first)
        call=parse(first)
        valid=sorted((call['a'],call['b']))==sorted((task['a'],task['b']))
    except ValueError as exc: observation='tool error: '+str(exc); valid=False
    messages.extend([{'role':'assistant','content':first},
                     {'role':'tool','content':observation},
                     {'role':'user','content':'Now emit JSON {"final":INTEGER}.'}])
    second=agent(messages)
    reward=final_step(second,task,valid)
    messages.append({'role':'assistant','content':second})
    return {'messages':messages,'reward':reward,'tool_valid':valid,'turns':2}
