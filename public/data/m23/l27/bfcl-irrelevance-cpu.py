"""Diez casos BFCL de irrelevancia, con abstención de herramienta explícita."""
import json
from pathlib import Path
import torch
ROOT=Path('agent-bench');ROOT.mkdir(parents=True,exist_ok=True)
def run(model,tok):
    data=[json.loads(s) for s in (ROOT/'bfcl-irrelevance.jsonl').read_text(encoding='utf8').splitlines()][:10]
    path=ROOT/'bfcl-irrelevance-results.json';results=json.loads(path.read_text(encoding='utf8')) if path.exists() else []
    done={r['id'] for r in results}
    for r in data:
        if r['id'] in done:continue
        prompt=('If none of the available functions can perform the request, reply exactly NO_TOOL. '
                'Otherwise return exactly one Python function call with keyword arguments. Do not execute it.\nFunctions: '+
                json.dumps(r['function'],ensure_ascii=False)+'\nRequest: '+r['question'][0][0]['content'])
        chat=tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=False,add_generation_prompt=True)
        batch=tok(chat,return_tensors='pt').to('cuda')
        with torch.no_grad():out=model.generate(**batch,max_new_tokens=80,do_sample=False,pad_token_id=tok.eos_token_id)
        raw=tok.decode(out[0,batch['input_ids'].shape[1]:],skip_special_tokens=True).strip()
        results.append({'id':r['id'],'prompt':prompt,'answer':raw,'success':raw=='NO_TOOL',
                        'input_tokens':int(batch['input_ids'].shape[1]),'output_tokens':int(out.shape[1]-batch['input_ids'].shape[1])})
        path.write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
        print('BFCL irrelevancia',r['id'],results[-1]['success'],repr(raw),flush=True)
    print('irrelevancia',sum(r['success'] for r in results),'/',len(results),flush=True)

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
