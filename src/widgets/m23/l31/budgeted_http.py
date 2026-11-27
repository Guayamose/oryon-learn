"""Cliente local que contabiliza cada prompt y salida antes de una llamada."""
import json
from urllib.request import Request,ProxyHandler,HTTPRedirectHandler,build_opener

MODEL='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
REV='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*a,**k):raise RuntimeError('redirect prohibited')

class Client:
    def __init__(self,port,budget,seed=31000):
        self.base=f'http://127.0.0.1:{port}';self.budget=budget;self.seed=seed;self.used=0;self.calls=0
    def post(self,path,data):
        req=Request(self.base+path,data=json.dumps(data).encode('utf8'),headers={'Content-Type':'application/json'})
        with build_opener(ProxyHandler({}),NoRedirect()).open(req,timeout=900) as response:return json.load(response)
    def generate(self,messages,index):
        prompt=self.post('/apply-template',{'messages':messages})['prompt']
        count=len(self.post('/tokenize',{'content':prompt,'parse_special':True,'add_special':True})['tokens'])
        allowance=min(192,self.budget-self.used-count)
        if allowance<1:return '',{'total_tokens':0,'budget_exhausted':True}
        result=self.post('/v1/chat/completions',{'model':MODEL,'messages':messages,'temperature':.7,
                                               'seed':self.seed+index,'max_tokens':allowance})
        if result.get('model')!=MODEL:raise ValueError('unexpected model')
        usage=result['usage']
        if usage['prompt_tokens']!=count or usage['total_tokens']>self.budget-self.used:
            raise ValueError('provider token count does not match budget accounting')
        self.used+=usage['total_tokens'];self.calls+=1
        return result['choices'][0]['message'].get('content') or '',usage
