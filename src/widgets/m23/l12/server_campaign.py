"""Campaña de l12 usando un único servidor llama.cpp local compartido."""
import argparse
import json
from pathlib import Path
from urllib.request import Request, ProxyHandler, HTTPRedirectHandler, build_opener
from campaign import run_one
from tool_bank import make_cases, tool_bank, retrieve_tools

MODEL='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
REVISION='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
SHAS=['dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
      '539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a']

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): raise RuntimeError('redirección no permitida')

class LocalServer:
    def __init__(self,port): self.url=f'http://127.0.0.1:{port}/v1/chat/completions'
    def grammar_from_schema(self,schema): return schema
    def create_chat_completion(self,*,messages,max_tokens,temperature,seed,grammar):
        payload={'model':MODEL,'messages':messages,'max_tokens':max_tokens,
                 'temperature':temperature,'seed':seed}
        if grammar is not None: payload['response_format']={'type':'json_schema','schema':grammar}
        request=Request(self.url,data=json.dumps(payload).encode('utf-8'),headers={'Content-Type':'application/json'})
        with build_opener(ProxyHandler({}),NoRedirect()).open(request,timeout=900) as response:
            data=json.load(response)
        if data.get('model')!=MODEL: raise ValueError('el servidor devolvió otro modelo')
        return data

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--output',required=True); parser.add_argument('--port',type=int,default=11441)
    parser.add_argument('--limit',type=int,default=150,help='150 para campaña; valores menores son pilotos')
    parser.add_argument('--device',choices=('cpu','cuda'),default='cpu')
    parser.add_argument('--batch-rows',type=int,help='Cede la ranura tras guardar este número de filas nuevas; se reanuda con la misma campaña')
    args=parser.parse_args()
    if not 1<=args.limit<=150: raise ValueError('límite inválido')
    if args.batch_rows is not None and args.batch_rows<1: raise ValueError('invalid batch size')
    meta={'protocol':3,'model':MODEL,'revision':REVISION,'expected_model_sha256':SHAS,
          'llama_server':'b9354 9777256c3','device':args.device,'context':8192,'temperature':0,
          'max_tokens':128,'limit':args.limit,'kind':'full' if args.limit==150 else 'pilot'}
    output=Path(args.output); done=set()
    if output.exists() and output.stat().st_size:
        lines=output.read_text(encoding='utf-8').splitlines()
        if json.loads(lines[0])!={'metadata':meta}: raise ValueError('metadatos distintos')
        for line in lines[1:]:
            row=json.loads(line); key=(row['mode'],row['constrained'],row['id'])
            if key in done: raise ValueError('fila duplicada')
            done.add(key)
    server=LocalServer(args.port);written=0
    with output.open('a',encoding='utf-8') as handle:
        if handle.tell()==0: handle.write(json.dumps({'metadata':meta})+'\n'); handle.flush()
        for mode in ('8','60','60-retrieved'):
            for constrained in (False,True):
                for row in make_cases(args.limit):
                    if (mode,constrained,row['id']) in done: continue
                    bank=tool_bank(8 if mode=='8' else 60)
                    if mode=='60-retrieved': bank=retrieve_tools(row['question'],bank,8)
                    result=run_one(server,row,bank,constrained,True); result['mode']=mode
                    handle.write(json.dumps(result,ensure_ascii=False)+'\n'); handle.flush()
                    print(mode,constrained,row['id'],result['initial']['exact'],result['final']['exact'],flush=True)
                    written+=1
                    if args.batch_rows is not None and written>=args.batch_rows:return

if __name__=='__main__': main()
