"""Comparación de propuestas de modelo y planificador PDDL local."""
import argparse
import json
from pathlib import Path
import re
import time
from urllib.request import Request,ProxyHandler,HTTPRedirectHandler,build_opener
from blocks import instance,validate,validate_problem,classical

MODEL='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
REV='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
SHAS=['dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
      '539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a']
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*a,**k):raise RuntimeError('redirect prohibited')

def task_prompt(n):
    names,_,goal=instance(n)
    return ('Blocks '+', '.join(names)+' start separately on the table. '
       'Build the tower whose on relations are '+str(sorted(goal))+'. '
       'Actions: ["stack",x,y] moves clear x from table onto distinct clear y; '
       '["unstack",x,y] moves clear x from y to table. '
       'Return only JSON {"plan":[["stack","b","a"], ...]}.')

def parse(text):
    def unique(items):
        value={}
        for k,v in items:
            if k in value:raise ValueError('duplicate key')
            value[k]=v
        return value
    try:
        obj=json.loads(text,object_pairs_hook=unique)
        if not isinstance(obj,dict) or set(obj)!={'plan'}:raise ValueError('expected plan object')
        return obj['plan']
    except (TypeError,ValueError) as exc:raise ValueError('invalid JSON plan') from exc

def run_one(n,seed,generate,planner):
    messages=[{'role':'system','content':'Return exactly the requested JSON; do not explain.'},
              {'role':'user','content':task_prompt(n)}]
    attempts=[]
    for round in range(3):
        raw,usage=generate(messages,seed+round)
        if type(usage.get('total_tokens')) is not int or usage['total_tokens']<0:raise RuntimeError('model token usage missing')
        try:
            plan=parse(raw);result=validate(n,plan)
        except ValueError as exc:
            plan=None;result={'valid':False,'error':str(exc)}
        attempts.append({'round':round,'raw':raw,'plan':plan,'check':result,'usage':usage})
        if result['valid']:break
        messages.extend([{'role':'assistant','content':raw},
                         {'role':'user','content':'Validation error: '+json.dumps(result)+'. Repair your plan.'}])
    classical_result=planner(n,None)
    names,initial,goal=instance(n)
    request=('Translate this blocks task to a PDDL problem for domain tiny-blocks. '
             'Use :objects with type block, :init and :goal with and. '
             'Output only PDDL. Objects: '+', '.join(names)+'. Initial facts: '+str(sorted(initial))+
             '. Goal facts: '+str(sorted(goal))+'.')
    raw_pddl,pddl_usage=generate([{'role':'user','content':request}],seed+5)
    if type(pddl_usage.get('total_tokens')) is not int or pddl_usage['total_tokens']<0:raise RuntimeError('model token usage missing')
    match=re.search(r'```(?:pddl)?\s*\n(.*?)```',raw_pddl,re.S|re.I)
    translated=(match.group(1) if match else raw_pddl).strip()
    try:
        validate_problem(n,translated)
    except ValueError as exc:
        translation={'valid':False,'result':None,'error':str(exc)}
    else:
        # Planner and infrastructure failures are not invalid model translations.
        translated_result=planner(n,translated)
        translation={'valid':True,'result':translated_result,'error':None}
    translation.update(raw=raw_pddl,usage=pddl_usage)
    return {'n':n,'seed':seed,'direct_valid':attempts[0]['check']['valid'],
            'repaired_valid':attempts[-1]['check']['valid'],'attempts':attempts,
            'classical':classical_result,'model_translation':translation,
            'classical_baseline':'deterministic PDDL from known state'}

def main():
    p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--port',type=int,default=11441)
    p.add_argument('--planner-python',required=True);p.add_argument('--device',choices=('cpu','cuda'),required=True)
    p.add_argument('--batch-rows',type=int,help='cede la ranura después de guardar esta cantidad de filas nuevas')
    args=p.parse_args()
    if args.batch_rows is not None and args.batch_rows<1:raise ValueError('batch size must be positive')
    meta={'model':MODEL,'revision':REV,'n_values':[2,3,4,5,6],'repeats':10,'rounds':3,
          'expected_model_sha256':SHAS,'device_declared':args.device,'server':'llama.cpp b9354 9777256c3',
          'temperature':.7,'seed_base':15000,'planner':'pyperplan 2.1 BFS',
          'limitation':'five task templates repeated under sampling; deterministic PDDL is a separate upper-bound baseline'}
    path=Path(args.output);done=set()
    if path.exists() and path.stat().st_size:
        lines=path.read_text(encoding='utf8').splitlines()
        if json.loads(lines[0])!={'metadata':meta}:raise ValueError('metadata mismatch')
        for line in lines[1:]:
            row=json.loads(line);key=(row['n'],row['seed'])
            if key in done:raise ValueError('duplicate row')
            done.add(key)
    def generate(messages,seed):
        request=Request(f'http://127.0.0.1:{args.port}/v1/chat/completions',
            data=json.dumps({'model':MODEL,'messages':messages,'temperature':.7,'seed':seed,'max_tokens':256}).encode(),
            headers={'Content-Type':'application/json'})
        start=time.perf_counter()
        with build_opener(ProxyHandler({}),NoRedirect()).open(request,timeout=900) as response:r=json.load(response)
        if r.get('model')!=MODEL:raise ValueError('unexpected model')
        usage=dict(r.get('usage',{}));usage['wall_seconds']=time.perf_counter()-start
        return r['choices'][0]['message'].get('content') or '',usage
    written=0
    with path.open('a',encoding='utf8') as output:
        if output.tell()==0:output.write(json.dumps({'metadata':meta})+'\n');output.flush()
        for n in range(2,7):
            for repeat in range(10):
                seed=15000+n*100+repeat*10
                if (n,seed) in done:continue
                start=time.perf_counter()
                row=run_one(n,seed,generate,lambda n,pddl:classical(n,args.planner_python,pddl))
                row['wall_seconds']=time.perf_counter()-start
                output.write(json.dumps(row,ensure_ascii=False)+'\n');output.flush()
                print(n,repeat,row['direct_valid'],row['repaired_valid'],flush=True)
                written+=1
                if args.batch_rows is not None and written>=args.batch_rows:return
if __name__=='__main__':main()
