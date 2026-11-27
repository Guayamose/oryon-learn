"""Comparación de l15 con servidor compartido, sin cargar pesos propios."""
import argparse
import json
from pathlib import Path
from urllib.request import Request,ProxyHandler,HTTPRedirectHandler,build_opener
import compare_agents as experiment
from react_engine import PolicyResponse

MODEL='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
REV='bb5d59e06d9551d752d08b292a50eb208b07ab1f'

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*a,**k):raise RuntimeError('redirect prohibited')

def configure(port,device):
    base=f'http://127.0.0.1:{port}'
    def post(path,data):
        request=Request(base+path,data=json.dumps(data).encode(),headers={'Content-Type':'application/json'})
        with build_opener(ProxyHandler({}),NoRedirect()).open(request,timeout=900) as response:return json.load(response)
    def count(messages):
        template=post('/apply-template',{'messages':messages})['prompt']
        return len(post('/tokenize',{'content':template,'parse_special':True,'add_special':True})['tokens'])
    def generate(messages,limit):
        expected=count(messages)
        answer=post('/v1/chat/completions',{'model':MODEL,'messages':messages,
                                          'temperature':0,'seed':905,'max_tokens':limit})
        if answer.get('model')!=MODEL:raise ValueError('unexpected model')
        usage=answer['usage']
        if type(usage.get('prompt_tokens')) is not int or usage['prompt_tokens']!=expected:
            raise RuntimeError('provider prompt token count mismatch')
        if type(usage.get('completion_tokens')) is not int or not 0<=usage['completion_tokens']<=limit:
            raise RuntimeError('provider completion token count mismatch')
        return PolicyResponse(answer['choices'][0]['message'].get('content') or '',
                              usage['prompt_tokens'],usage['completion_tokens'])
    experiment.MODEL=MODEL;experiment.REV=REV;experiment.device=device+'-server-declared'
    experiment.count=count;experiment.generate=generate

def main():
    import os
    parser=argparse.ArgumentParser();parser.add_argument('--output',required=True)
    parser.add_argument('--data',required=True);parser.add_argument('--port',type=int,default=11441)
    parser.add_argument('--device',choices=('cpu','cuda'),required=True)
    args=parser.parse_args();configure(args.port,args.device)
    os.environ['ORYON_PLAN_OUTPUT']=args.output;os.environ['ORYON_PLAN_DATA']=args.data
    # main() del laboratorio llama load_model(); la variante HTTP no necesita pesos.
    experiment.load_model=lambda:None
    experiment.main()
if __name__=='__main__':main()
