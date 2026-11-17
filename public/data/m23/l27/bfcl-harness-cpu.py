"""BFCL irrelevance con el arnés extensible y comprobación exacta de abstención."""
import importlib.util,json,sys,tempfile
from pathlib import Path
import torch
ROOT=Path('agent-bench');ROOT.mkdir(parents=True,exist_ok=True)
def run(model,tok):
 spec=importlib.util.spec_from_file_location('harness_bfcl',Path('harness.py'))
 h=importlib.util.module_from_spec(spec);sys.modules[spec.name]=h;spec.loader.exec_module(h)
 cases=[json.loads(s) for s in (ROOT/'bfcl-irrelevance.jsonl').read_text(encoding='utf8').splitlines()][:10]
 by_id={r['id']:r for r in cases}
 class Environment:
  def __init__(self,task):
   self.task=task;self.temp=tempfile.TemporaryDirectory(prefix='bfcl-bench-');self.root=Path(self.temp.name);self.response=None
  def close(self):self.temp.cleanup()
  def read(self,arg):raise ValueError('sin lectura de archivos')
  def db(self,arg):raise ValueError('sin base')
  def write(self,arg):
   data=json.loads(arg)
   if set(data)!={'path','content'} or data['path']!='response.txt' or not isinstance(data['content'],str):raise ValueError('salida inválida')
   (self.root/'response.txt').write_text(data['content'],encoding='utf8');return 'ok'
  def check(self):
   p=self.root/'response.txt'
   if not p.exists():return False,'sin respuesta'
   return p.read_text(encoding='utf8').strip()=='NO_TOOL','abstención exacta NO_TOOL'
 path=ROOT/'bfcl-harness-results.json';records=json.loads(path.read_text(encoding='utf8')) if path.exists() else []
 done={r['task'] for r in records}
 for row in cases:
  if row['id'] in done:continue
  prompt=('If none of the available functions can perform the request, reply exactly NO_TOOL. '
          'Otherwise return exactly one Python function call with keyword arguments. Do not execute it.\nFunctions: '+
          json.dumps(row['function'],ensure_ascii=False)+'\nRequest: '+row['question'][0][0]['content'])
  task=h.Task(row['id'],'bfcl',prompt,1,0)
  def agent(task,tools):
   chat=tok.apply_chat_template([{'role':'user','content':task.instruction}],tokenize=False,add_generation_prompt=True)
   batch=tok(chat,return_tensors='pt').to('cpu')
   with torch.no_grad():output=model.generate(**batch,max_new_tokens=80,do_sample=False,pad_token_id=tok.eos_token_id)
   n=int(batch['input_ids'].shape[1]);generated=output[0,n:];raw=tok.decode(generated,skip_special_tokens=True).strip()
   tools['write'](json.dumps({'path':'response.txt','content':raw},ensure_ascii=False))
   return {'raw':raw,'input_tokens':n,'output_tokens':int(len(generated))}
  result=h.run(task,agent,environment_factory=Environment);result['prompt']=prompt
  records.append(result);path.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
  print('BFCL arnés',task.id,result['success'],flush=True)
 print('BFCL irrelevancia arnés:',sum(r['success'] is True for r in records),'/',len(records),flush=True)

if __name__=='__main__':
    import hashlib,requests
    path=ROOT/'bfcl-irrelevance.jsonl'
    if not path.exists():
        url='https://raw.githubusercontent.com/ShishirPatil/gorilla/6ea57973c7a6097fd7c5915698c54c17c5b1b6c8/berkeley-function-call-leaderboard/bfcl_eval/data/BFCL_v4_irrelevance.json'
        response=requests.get(url,timeout=90);response.raise_for_status();path.write_bytes(response.content)
    if hashlib.sha256(path.read_bytes()).hexdigest()!='2b6ed4c2e992cdcf5f1678a701851f944bef7550ee026ed1ddb89efed5be01a6':raise ValueError('Hash BFCL inesperado')


if __name__=='__main__':
 import torch
 from huggingface_hub import hf_hub_download
 from transformers import AutoTokenizer
 from llama_cpp import Llama
 from cpu_adapter import ModelAdapter,TokenizerAdapter
 repo='Qwen/Qwen2.5-7B-Instruct-GGUF';rev='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
 names=['qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf','qwen2.5-7b-instruct-q4_k_m-00002-of-00002.gguf']
 paths=[hf_hub_download(repo,name,revision=rev) for name in names]
 model=Llama(model_path=paths[0],n_ctx=2048,n_threads=8,n_batch=512,n_gpu_layers=0,verbose=False)
 tok=AutoTokenizer.from_pretrained('Qwen/Qwen2.5-7B-Instruct',revision='a09a35458c702b33eeacc393d103063234e8bc28')
 torch.cuda.synchronize=lambda:None
 run(ModelAdapter(model),TokenizerAdapter(tok,model))
