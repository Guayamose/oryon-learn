"""Ejecuta un DAG con herramientas explícitas y referencias a dependencias."""
import json
from planning import execute_dag


def execute_plan(nodes, tools, cache=None):
    if not isinstance(nodes,list) or not 1<=len(nodes)<=4: raise ValueError('invalid plan')
    if any(not isinstance(n,dict) or set(n)!={'id','deps','tool','argument'} or not isinstance(n['id'],str)
           or n['tool'] not in tools or not isinstance(n['deps'],list) or not isinstance(n['argument'],dict) for n in nodes):
        raise ValueError('invalid node')
    plan={n['id']:n['deps'] for n in nodes}
    if len(plan)!=len(nodes): raise ValueError('duplicate node')
    args={n['id']:n['argument'] for n in nodes}
    names={n['id']:n['tool'] for n in nodes}
    if cache is None: cache={}
    def run_node(node,deps):
        def resolve(value):
            if isinstance(value,dict) and set(value)=={'ref'}:
                if value['ref'] not in deps: raise ValueError('reference must be a dependency')
                return int(deps[value['ref']])
            if isinstance(value,dict): return {k:resolve(v) for k,v in value.items()}
            if isinstance(value,list): return [resolve(v) for v in value]
            return value
        argument=resolve(args[node])
        key=json.dumps([node,names[node],argument,deps],sort_keys=True)
        if key not in cache: cache[key]=tools[names[node]](json.dumps(argument))
        return cache[key]
    return execute_dag(plan,run_node,workers=4)
