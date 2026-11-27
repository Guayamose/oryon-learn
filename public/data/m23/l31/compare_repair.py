"""Compara reparaciones con un mismo techo de tokens, sobre diez tareas."""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import time
from budgeted_http import Client,MODEL,REV
from staged_repair import repair
from harness import Task,tasks
from audit import PolynomialEnvironment

here=Path(__file__).resolve().parent
root=next((p for p in here.parents if (p/'src/widgets/m23/l14/codeact_repair.py').exists()),None)
if root is not None:sys.path.insert(0,str(root/'src/widgets/m23/l14'))
from codeact_repair import codeact_session
from session_bridge import WSLSession

def main():
    p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--port',type=int,default=11441)
    p.add_argument('--sandbox-cli',required=True);p.add_argument('--session-cli',required=True)
    p.add_argument('--budget',type=int,default=4096)
    p.add_argument('--batch-rows',type=int,help='cede la ranura tras guardar este número de filas nuevas')
    p.add_argument('--backend',choices=('cpu-no-repack','cuda'),required=True,help='backend de la instancia verificada')
    p.add_argument('--pilot',action='store_true',help='una tarea sintética distinta del conjunto reservado')
    args=p.parse_args()
    if args.budget<1:raise ValueError('invalid budget')
    if args.batch_rows is not None and args.batch_rows<1:raise ValueError('invalid batch size')
    path=Path(args.output);done=set()
    metadata={'model':MODEL,'revision':REV,'task_family':'l27 fix','tasks':1 if args.pilot else 10,'budget_total_tokens':args.budget,
              'stage_proposals':3,'codeact_max_calls':4,'seed':31000,
              'protocol':3,'kind':'pilot' if args.pilot else 'evaluation','backend_declared':args.backend,
              'expected_model_sha256':['dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
                                       '539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a'],
              'limitation':'same ceiling, actual token expenditure can differ; persistent sandbox for codeact'}
    if path.exists() and path.stat().st_size:
        lines=path.read_text(encoding='utf8').splitlines()
        if json.loads(lines[0])!={'metadata':metadata}:raise ValueError('configuration mismatch')
        for line in lines[1:]:
            r=json.loads(line);key=(r['task'],r['variant'])
            if key in done:raise ValueError('duplicate result')
            done.add(key)
    def linux_path(path):return subprocess.check_output(['wsl','-d','Ubuntu','--','wslpath','-a',str(Path(path).resolve())],text=True).strip()
    single=linux_path(args.sandbox_cli);session_cli=linux_path(args.session_cli)
    def sandbox(cli,data):
        proc=subprocess.run(['wsl','-d','Ubuntu','--','python3',cli],input=json.dumps(data),
                            capture_output=True,text=True,timeout=90)
        if proc.returncode:raise RuntimeError('sandbox bridge failed')
        return json.loads(proc.stdout)
    def visible(code,tests):
        result=sandbox(single,{'code':code+'\n'+'\n'.join(tests)+'\nprint("CHECK_OK")'})
        if result.get('status')!='ok':raise RuntimeError('sandbox inconclusive: '+str(result.get('status')))
        a=result['result']['actions'][0]
        return a['status']=='ok' and 'CHECK_OK' in a['output'].splitlines()
    written=0
    with path.open('a',encoding='utf8') as output:
        if output.tell()==0:output.write(json.dumps({'metadata':metadata})+'\n');output.flush()
        selected=([Task('pilot-fix-10','fix','Repara calc.py: la función calc(x) debe devolver x + 12. No cambies el nombre ni el argumento.',2,10)]
                  if args.pilot else [x for x in tasks() if x.kind=='fix'])
        for task in selected:
            for variant in ('stage','codeact'):
                if (task.id,variant) in done:continue
                started=time.perf_counter();client=Client(args.port,args.budget,seed=31000+task.seed*10)
                if variant=='stage':
                    generate=lambda prompt,index:client.generate([{'role':'user','content':prompt}],index)
                    result=repair(task,generate,visible,proposals=3)
                    success=result['success']
                else:
                    env=PolynomialEnvironment(task)
                    try:
                        source=env.read('calc.py')
                        tests=[f'assert calc(-1)=={-1+task.seed+2}',f'assert calc(1)=={1+task.seed+2}']
                        with WSLSession(session_cli) as session:
                            result=codeact_session(task.instruction,source,client.generate,session,
                                lambda code:all(visible(code,[test]) for test in tests))
                        if result['candidate'] is not None:
                            env.write(json.dumps({'path':'calc.py','content':result['candidate']}))
                        success=bool(env.check()[0])
                    finally:env.close()
                row={'task':task.id,'variant':variant,'success':success,'tokens':client.used,
                     'model_calls':client.calls,'seconds':time.perf_counter()-started,'result':result}
                output.write(json.dumps(row,ensure_ascii=False)+'\n');output.flush()
                print(task.id,variant,success,client.used,flush=True)
                written+=1
                if args.batch_rows is not None and written>=args.batch_rows:return
if __name__=='__main__':main()
