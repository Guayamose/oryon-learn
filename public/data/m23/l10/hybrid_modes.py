"""Compara Qwen3 con y sin pensamiento en 200 filas fijas de MATH-500."""
import argparse
import hashlib
import importlib.metadata
import json
from pathlib import Path
import random
import time
import torch
from datasets import load_dataset
from transformers import AutoModelForCausalLM,AutoTokenizer,StoppingCriteria,StoppingCriteriaList
import math_eval
from math_eval import grade

REV='70d244cc86ccca08cf5af4e1e306ecf908b1ad5e'
DATA_REV='6e4ed1a2a79af7d8630a6b768ec859cb5af4d3be'
CONDITIONS={'sin_pensamiento':None,'pensamiento_256':256,'pensamiento_1024':1024}

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

class StopSequence(StoppingCriteria):
    def __init__(self,ids):self.ids=ids
    def __call__(self,input_ids,scores,**kwargs):
        return torch.tensor([input_ids.shape[1]>=len(self.ids) and input_ids[0,-len(self.ids):].tolist()==self.ids],device=input_ids.device)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--count',type=int,default=200);ap.add_argument('--answer-tokens',type=int,default=256)
    args=ap.parse_args();base=Path(args.model_path)
    if base.name!=REV or not 1<=args.count<=200:ap.error('Revisión o número inválido')
    if not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    data=load_dataset('HuggingFaceH4/MATH-500',revision=DATA_REV,split='test')
    files=['model-00001-of-00002.safetensors','model-00002-of-00002.safetensors']
    protocol={'revision':REV,'weights':{name:digest(base/name) for name in files},'data_revision':DATA_REV,
              'rows':[0,args.count-1],'conditions':CONDITIONS,'answer_tokens':args.answer_tokens,
              'math_verify':importlib.metadata.version('math-verify'),'code_sha256':digest(__file__),
              'grader_sha256':digest(math_eval.__file__),
              'seed_rule':'920000 + problem','temperature':.6,'top_p':.95,'top_k':0,'torch':torch.__version__}
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True);meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo diferente')
    if not meta.exists():meta.write_text(json.dumps(protocol,ensure_ascii=False,indent=2),encoding='utf8')
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token
    model=AutoModelForCausalLM.from_pretrained(base,dtype=torch.bfloat16,local_files_only=True).to('cuda').eval()
    close=tok.encode('</think>',add_special_tokens=False)
    if not close:raise ValueError('Cierre no tokenizable')
    stop=StoppingCriteriaList([StopSequence(close)])
    eos=model.generation_config.eos_token_id
    eos_ids=set(eos if isinstance(eos,list) else [eos]) | {tok.eos_token_id}
    for i in range(args.count):
        row=data[i];prompt='Solve the problem and give the final answer in a LaTeX box.\n'+row['problem']
        for name,cap in CONDITIONS.items():
            file=out/f'{i:03d}-{name}.json'
            if file.exists():continue
            enc=tok.apply_chat_template([{'role':'user','content':prompt}],add_generation_prompt=True,
                    enable_thinking=cap is not None,tokenize=True,return_tensors='pt',return_dict=True).to('cuda')
            ids=enc['input_ids'];thought=[];forced=False
            torch.manual_seed(920000+i);torch.cuda.synchronize();start=time.perf_counter()
            if cap is not None:
                with torch.inference_mode():
                    result=model.generate(input_ids=ids,attention_mask=torch.ones_like(ids),do_sample=True,
                        temperature=.6,top_p=.95,top_k=0,max_new_tokens=cap,
                        stopping_criteria=stop,pad_token_id=tok.eos_token_id)
                thought=result[0,ids.shape[1]:].tolist()
                closed=len(thought)>=len(close) and thought[-len(close):]==close
                if closed:thought=thought[:-len(close)]
                elif thought and thought[-1] in eos_ids:thought=thought[:-1]
                forced=not closed
                ids=torch.cat([ids,torch.tensor([thought+close],dtype=ids.dtype,device='cuda')],dim=1)
            with torch.inference_mode():
                result=model.generate(input_ids=ids,attention_mask=torch.ones_like(ids),do_sample=True,
                    temperature=.6,top_p=.95,top_k=0,max_new_tokens=args.answer_tokens,pad_token_id=tok.eos_token_id)
            answer_ids=result[0,ids.shape[1]:].tolist();torch.cuda.synchronize();seconds=time.perf_counter()-start
            answer=tok.decode(answer_ids,skip_special_tokens=True);correct=grade(row['answer'],answer)
            record={'problem':i,'unique_id':row['unique_id'],'level':row['level'],'condition':name,
                    'gold':row['answer'],'thought':tok.decode(thought,skip_special_tokens=True),'answer':answer,
                    'correct':correct,'input_tokens':int(enc['attention_mask'].sum()),'thought_tokens':len(thought),
                    'answer_tokens':len(answer_ids),'closing_tokens':len(close) if cap is not None else 0,
                    'forced_close':forced,'seconds':seconds,
                    'unexpected_thought':cap is None and '<think>' in answer}
            tmp=file.with_suffix('.tmp');tmp.write_text(json.dumps(record,ensure_ascii=False),encoding='utf8');tmp.replace(file)
            print('problema',i,name,'pensamiento',len(thought),'correcto',correct,flush=True)
    summary={}
    for name in CONDITIONS:
        rows=[json.loads((out/f'{i:03d}-{name}.json').read_text(encoding='utf8')) for i in range(args.count)]
        values=[int(r['correct'] is True) for r in rows];rng=random.Random(73)
        bootstrap=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(2000))
        known=[r for r in rows if r['correct'] is not None]
        summary[name]={'accuracy_abstentions_counted_zero':sum(values)/len(values),
                       'accuracy_among_parsed':sum(r['correct'] is True for r in known)/len(known) if known else None,
                       'abstentions':sum(r['correct'] is None for r in rows),
                       'bootstrap_95':[bootstrap[49],bootstrap[1949]],
                       'unexpected_thought':sum(r['unexpected_thought'] for r in rows),
                       'mean_thought_tokens':sum(r['thought_tokens'] for r in rows)/len(rows),
                       'mean_seconds':sum(r['seconds'] for r in rows)/len(rows)}
    base=[json.loads((out/f'{i:03d}-sin_pensamiento.json').read_text(encoding='utf8')) for i in range(args.count)]
    summary['paired_differences']={}
    for name in ('pensamiento_256','pensamiento_1024'):
        other=[json.loads((out/f'{i:03d}-{name}.json').read_text(encoding='utf8')) for i in range(args.count)]
        diffs=[int(b['correct'] is True)-int(a['correct'] is True) for a,b in zip(base,other)]
        rng=random.Random(73);boot=sorted(sum(rng.choice(diffs) for _ in diffs)/len(diffs) for _ in range(2000))
        summary['paired_differences'][name]={'mean':sum(diffs)/len(diffs),'bootstrap_95':[boot[49],boot[1949]]}
    (out/'summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(summary,ensure_ascii=False,indent=2),flush=True)

if __name__=='__main__':main()
