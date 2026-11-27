"""MBPP local con servidor 7B y sandbox. Registra costes, no los iguala."""
import argparse
import json
import hashlib
from pathlib import Path
import subprocess
import time
from urllib.request import Request, ProxyHandler, HTTPRedirectHandler, build_opener
from mbpp_protocol import run_one
from pure_python import check_pure
from model_integrity import verify as verify_manifest

MODEL='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
REV='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
DATA_REV='4bb6404fdc6cacfda99d4ac4205087b89d32030c'
SHAS=['dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
      '539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a']

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*a,**k): raise RuntimeError('redirección no permitida')

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',required=True); parser.add_argument('--port',type=int,default=11441)
    parser.add_argument('--n',type=int,default=50); parser.add_argument('--rounds',type=int,default=2)
    parser.add_argument('--device',choices=('cpu','cuda'),required=True)
    parser.add_argument('--model-path',required=True,help='primer fragmento GGUF local')
    parser.add_argument('--max-new',type=int,help='pausa tras este número de filas nuevas completas')
    parser.add_argument('--verified-model-manifest',help='manifiesto SHA de fragmentos creado previamente')
    args=parser.parse_args()
    if not 1<=args.n<=500 or not 0<=args.rounds<=4: raise ValueError('configuración inválida')
    if args.max_new is not None and args.max_new<1:raise ValueError('max-new debe ser positivo')
    first=Path(args.model_path).resolve()
    if first.name!=MODEL:raise ValueError('nombre del primer fragmento distinto al modelo fijado')
    files=(first,first.with_name(MODEL.replace('00001-of-00002','00002-of-00002')))
    if args.verified_model_manifest:
        verified=verify_manifest(files,args.verified_model_manifest)
        hashes=[verified[file.name] for file in files]
    else:
        hashes=[]
        for file in files:
            h=hashlib.sha256()
            with file.open('rb') as stream:
                for block in iter(lambda:stream.read(1024*1024),b''):h.update(block)
            hashes.append(h.hexdigest())
    if hashes!=SHAS:raise ValueError('hashes de modelo local no coinciden')
    from datasets import load_dataset
    data=load_dataset('google-research-datasets/mbpp',revision=DATA_REV,split='test')
    manifest_path=Path(__file__).with_name('mbpp_selected_pure.json')
    manifest=json.loads(manifest_path.read_text(encoding='utf8'))
    filter_hash=hashlib.sha256(Path(__file__).with_name('pure_python.py').read_bytes()).hexdigest()
    if manifest.get('revision')!=DATA_REV or manifest.get('filter_sha256')!=filter_hash or len(manifest.get('rows',[]))!=50:
        raise ValueError('manifiesto de tareas incompatible')
    if args.n>50:raise ValueError('el manifiesto fija 50 tareas como máximo')
    selected=manifest['rows'][:args.n];ids=[r['index'] for r in selected]
    for entry in selected:
        row=data[entry['index']]
        source='\n'.join([row.get('test_setup_code',''),row['code'],*row['test_list'],*row.get('challenge_test_list',[])])
        if row['task_id']!=entry['task_id'] or hashlib.sha256(source.encode()).hexdigest()!=entry['reference_sha256'] or not check_pure(source)[0]:
            raise ValueError('una tarea seleccionada ha cambiado')
    local_files=('mbpp_campaign.py','mbpp_protocol.py','pure_python.py','model_integrity.py','sandbox.py','sandbox_cli.py','sandbox_boot.sh','worker.py')
    protocol_hashes={name:hashlib.sha256(Path(__file__).with_name(name).read_bytes()).hexdigest() for name in local_files}
    info={'model':MODEL,'model_revision':REV,'dataset_revision':DATA_REV,'split':'test',
          'expected_model_sha256':SHAS,'verified_model_sha256':hashes,'device_declared':args.device,'server':'llama.cpp b9354 9777256c3',
          'indices':ids,'seed':1430,'rounds':args.rounds,'max_completion_per_round':256,
          'selection_manifest_sha256':hashlib.sha256(manifest_path.read_bytes()).hexdigest(),
          'pure_python_sha256':filter_hash,'protocol_sha256':protocol_hashes,
          'generation_seed_rule':'1430 + task_id*1000 + attempt (reflection offset 100)',
          'temperature':.7,'budget':'common output cap; actual input and output tokens may differ',
          'protocol_version':'pure-python-equal-first-output-ceiling-v3'}
    output=Path(args.output); done=set()
    if output.exists() and output.stat().st_size:
        lines=output.read_text(encoding='utf8').splitlines()
        if json.loads(lines[0])!={'metadata':info}: raise ValueError('configuración distinta')
        for line in lines[1:]:
            row=json.loads(line); key=(row['task_id'],row['method'])
            if key in done: raise ValueError('duplicado')
            done.add(key)
    bridge=Path(__file__).with_name('sandbox_cli.py').resolve()
    linux_path=subprocess.check_output(['wsl','-d','Ubuntu','--','wslpath','-a',str(bridge)],text=True).strip()
    def sandbox(code):
        proc=subprocess.run(['wsl','-d','Ubuntu','--','python3',linux_path],
            input=json.dumps({'code':code}),capture_output=True,text=True,timeout=90)
        if proc.returncode:return {'status':'wsl_error','output':proc.stderr[-500:]}
        return json.loads(proc.stdout)
    def generate(prompt,maximum,attempt):
        payload={'model':MODEL,'messages':[{'role':'user','content':prompt}],
                 'temperature':.7,'seed':1430+current_task_id*1000+attempt,'max_tokens':maximum}
        request=Request(f'http://127.0.0.1:{args.port}/v1/chat/completions',data=json.dumps(payload).encode(),
                        headers={'Content-Type':'application/json'})
        started=time.monotonic()
        with build_opener(ProxyHandler({}),NoRedirect()).open(request,timeout=900) as response: result=json.load(response)
        if result.get('model')!=MODEL: raise ValueError('modelo distinto')
        usage=dict(result.get('usage',{}));usage['wall_seconds']=time.monotonic()-started
        usage['finish_reason']=result['choices'][0].get('finish_reason')
        return result['choices'][0]['message'].get('content') or '',usage
    written=0
    with output.open('a',encoding='utf8') as handle:
        if handle.tell()==0:handle.write(json.dumps({'metadata':info})+'\n');handle.flush()
        for index in ids:
            row=data[index]
            current_task_id=row['task_id']
            for method in ('resample','binary','repair','reflexion'):
                if (row['task_id'],method) in done: continue
                result=run_one(row,method,generate,sandbox,rounds=args.rounds)
                handle.write(json.dumps(result,ensure_ascii=False)+'\n');handle.flush()
                print(row['task_id'],method,result['success'],result['completion_tokens'],flush=True)
                written+=1
                if args.max_new is not None and written>=args.max_new:return

if __name__=='__main__': main()
