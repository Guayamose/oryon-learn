"""Campaña de pipeline usando localhost y sandbox l14 mediante WSL."""
import argparse
import json
from pathlib import Path
import subprocess
from urllib.request import Request,ProxyHandler,HTTPRedirectHandler,build_opener
from staged_repair import repair
from harness import tasks

MODEL='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
REV='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*a,**k):raise RuntimeError('redirect prohibited')

def main():
    p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--port',type=int,default=11441)
    p.add_argument('--sandbox-cli',required=True);args=p.parse_args()
    path=Path(args.output);done=set()
    meta={'model':MODEL,'revision':REV,'task_family':'l27 fix','n_tasks':10,'proposals':3,
          'temperature':.7,'context':'server configured separately','seed':31000}
    if path.exists() and path.stat().st_size:
        lines=path.read_text(encoding='utf8').splitlines()
        if json.loads(lines[0])!={'metadata':meta}:raise ValueError('metadata mismatch')
        for line in lines[1:]:
            row=json.loads(line)
            if row['task'] in done:raise ValueError('duplicate task')
            done.add(row['task'])
    linux_path=subprocess.check_output(['wsl','-d','Ubuntu','--','wslpath','-a',str(Path(args.sandbox_cli).resolve())],text=True).strip()
    def check_tests(code,tests):
        payload={'code':code+'\n'+'\n'.join(tests)+'\nprint("CHECK_OK")'}
        proc=subprocess.run(['wsl','-d','Ubuntu','--','python3',linux_path],
                            input=json.dumps(payload),capture_output=True,text=True,timeout=90)
        if proc.returncode:raise RuntimeError('sandbox bridge failed')
        result=json.loads(proc.stdout)
        if result.get('status')!='ok':raise RuntimeError('sandbox inconclusive: '+str(result.get('status')))
        action=result['result']['actions'][0]
        return action['status']=='ok' and 'CHECK_OK' in action['output'].splitlines()
    with path.open('a',encoding='utf8') as out:
        if out.tell()==0:out.write(json.dumps({'metadata':meta})+'\n');out.flush()
        for task in (x for x in tasks() if x.kind=='fix'):
            if task.id in done:continue
            def generate(prompt,index):
                payload={'model':MODEL,'messages':[{'role':'user','content':prompt}],
                         'temperature':.7,'seed':31000+task.seed*10+index,'max_tokens':192}
                request=Request(f'http://127.0.0.1:{args.port}/v1/chat/completions',
                    data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
                with build_opener(ProxyHandler({}),NoRedirect()).open(request,timeout=900) as response:result=json.load(response)
                if result.get('model')!=MODEL:raise ValueError('unexpected model')
                return result['choices'][0]['message'].get('content') or '',result.get('usage',{})
            row=repair(task,generate,check_tests)
            out.write(json.dumps(row,ensure_ascii=False)+'\n');out.flush()
            print(task.id,row['success'],flush=True)
if __name__=='__main__':main()
