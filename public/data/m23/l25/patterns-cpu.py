"""Cinco patrones para un mismo problema, con una instancia 7B real."""
import json,re,time
from pathlib import Path
import torch
ROOT=Path('workflow-lab');ROOT.mkdir(parents=True,exist_ok=True)
def run(model,tok):
    example=json.loads((ROOT/'gsm8k-test.jsonl').read_text(encoding='utf8').splitlines()[20])
    question=example['question'];gold=example['answer'].split('####')[-1].strip()
    path=ROOT/'patterns_real.json';records=json.loads(path.read_text(encoding='utf8')) if path.exists() else []
    done={r['pattern'] for r in records}
    for pattern in ('cadena','ruta','paralelo','orquestador','evaluador'):
        if pattern in done:continue
        events=[]
        def call(name,prompt,deps):
            chat=tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=False,add_generation_prompt=True)
            batch=tok(chat,return_tensors='pt').to('cuda');torch.cuda.synchronize();start=time.perf_counter()
            with torch.no_grad():out=model.generate(**batch,max_new_tokens=96,do_sample=False,pad_token_id=tok.eos_token_id)
            torch.cuda.synchronize()
            generated=out[0,batch['input_ids'].shape[1]:];answer=tok.decode(generated,skip_special_tokens=True).strip()
            events.append({'id':name,'deps':deps,'prompt':prompt,'text':answer,'input_tokens':int(batch['input_ids'].shape[1]),
                           'output_tokens':int(len(generated)),'seconds':time.perf_counter()-start})
            return answer
        if pattern=='cadena':
            a=call('extraer','List the relevant quantities without solving.\n'+question,[])
            answer=call('resolver','Solve the original problem using these quantities. Finish with FINAL: number.\n'+question+'\n'+a,['extraer'])
        elif pattern=='ruta':
            a=call('enrutar','Classify this request as MATH or OTHER. Reply only one word.\n'+question,[])
            answer=call('resolver','Solve this problem and finish with FINAL: number.\n'+question+'\nRouting decision: '+a,['enrutar'])
        elif pattern=='paralelo':
            parts=[call('trabajador '+str(i),'Solve independently; use method '+str(i)+'.\n'+question,[]) for i in (1,2,3)]
            answer=call('combinar','Choose an answer from these independent attempts. Finish with FINAL: number.\n'+question+'\n'+'\n'.join(parts),['trabajador 1','trabajador 2','trabajador 3'])
        elif pattern=='orquestador':
            plan=call('plan','Break this problem into two short subquestions, one per line.\n'+question,[])
            lines=[s.strip() for s in plan.splitlines() if s.strip()];queries=lines[:2] if len(lines)>=2 else [question,question]
            parts=[call('trabajador '+str(i+1),'Solve this subquestion in context.\nOriginal: '+question+'\nSubquestion: '+q,['plan']) for i,q in enumerate(queries)]
            answer=call('combinar','Answer the original problem from these partial results. Finish with FINAL: number.\n'+question+'\n'+'\n'.join(parts),['trabajador 1','trabajador 2'])
        else:
            draft=call('borrador','Solve this problem.\n'+question,[])
            review=call('evaluar','Check this solution for errors.\nProblem: '+question+'\nSolution: '+draft,['borrador'])
            answer=call('revisar','Produce a corrected final answer. Finish with FINAL: number.\n'+question+'\nDraft: '+draft+'\nReview: '+review,['evaluar'])
        match=re.search(r'FINAL\s*:\s*\$?\s*([-+]?\d[\d,]*(?:\.\d+)?)',answer,re.I)
        value=match.group(1).replace(',','') if match else None
        record={'pattern':pattern,'question':question,'gold':gold,'events':events,'answer':answer,'parsed':value,
                'exact':value==gold.replace(',','') if value else False,
                'tokens':sum(e['input_tokens']+e['output_tokens'] for e in events),
                'sequential_seconds':sum(e['seconds'] for e in events)}
        records.append(record);path.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
        print('pattern',pattern,'exact',record['exact'],'tokens',record['tokens'],flush=True)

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
