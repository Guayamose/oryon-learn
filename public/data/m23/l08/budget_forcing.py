"""MATH-500: cierre y extensión del pensamiento con checkpoints por problema."""
import argparse
import hashlib
import importlib.metadata
import json
from pathlib import Path
import time

import torch
from datasets import load_dataset
from transformers import AutoModelForCausalLM,AutoTokenizer,StoppingCriteria,StoppingCriteriaList
from math_eval import grade

MODEL_REV='ad9f0ae0864d7fbcd1cd905e3c6c5b069cc8b562'
DATA_REV='6e4ed1a2a79af7d8630a6b768ec859cb5af4d3be'
CONDITIONS={'cap256':(256,0),'cap512':(512,0),'cap1024':(1024,0),
            'wait1':(1024,1),'wait2':(1024,2)}

class StopSequence(StoppingCriteria):
    def __init__(self,sequence): self.sequence=sequence
    def __call__(self,input_ids,scores,**kwargs):
        if input_ids.shape[1]<len(self.sequence): return torch.tensor([False],device=input_ids.device)
        return torch.tensor([input_ids[0,-len(self.sequence):].tolist()==self.sequence],device=input_ids.device)

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''): h.update(chunk)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--count',type=int,default=200);ap.add_argument('--answer-tokens',type=int,default=256)
    args=ap.parse_args()
    model_path=Path(args.model_path)
    if model_path.name!=MODEL_REV or not 1<=args.count<=200: ap.error('Revisión o número de problemas inválido')
    if not torch.cuda.is_available(): raise RuntimeError('Se requiere CUDA')
    data=load_dataset('HuggingFaceH4/MATH-500',revision=DATA_REV,split='test')
    protocol={'model_revision':MODEL_REV,'model_sha256':digest(model_path/'model.safetensors'),
              'data_revision':DATA_REV,'split':'test','rows':[0,args.count-1],
              'conditions':{k:list(v) for k,v in CONDITIONS.items()},'answer_tokens':args.answer_tokens,'temperature':.6,'top_p':.95,'top_k':0,
              'seed':'880000 + problem','torch':torch.__version__,
              'math_verify':importlib.metadata.version('math-verify'),'code_sha256':digest(__file__),
              'grader_sha256':digest(Path(__file__).with_name('math_eval.py'))}
    out=Path(args.output); out.mkdir(parents=True,exist_ok=True); meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:
        raise ValueError('El protocolo no coincide con la campaña previa')
    if not meta.exists():meta.write_text(json.dumps(protocol,indent=2,ensure_ascii=False),encoding='utf8')
    tok=AutoTokenizer.from_pretrained(model_path,local_files_only=True);tok.pad_token=tok.eos_token
    model=AutoModelForCausalLM.from_pretrained(model_path,dtype=torch.bfloat16,local_files_only=True).to('cuda').eval()
    close=tok.encode('</think>',add_special_tokens=False)
    if not close: raise ValueError('No se pudo tokenizar el cierre de pensamiento')
    stop=StoppingCriteriaList([StopSequence(close)])
    for problem in range(args.count):
        row=data[problem]
        prompt='Solve the problem carefully. Give the final answer in a LaTeX box.\n'+row['problem']
        encoded=tok.apply_chat_template([{'role':'user','content':prompt}],add_generation_prompt=True,
                                        tokenize=True,return_tensors='pt',return_dict=True).to('cuda')
        for name,(cap,waits) in CONDITIONS.items():
            file=out/f'{problem:03d}-{name}.json'
            if file.exists(): continue
            torch.manual_seed(880000+problem)
            ids=encoded['input_ids']; mask=encoded['attention_mask']; thought=[]; trace_parts=[]; actual_waits=0; inserted_tokens=0
            forced=False; started=time.perf_counter()
            for segment in range(waits+1):
                remaining=cap-len(thought)
                if remaining<=0: forced=True; break
                with torch.inference_mode():
                    output=model.generate(input_ids=ids,attention_mask=mask,do_sample=True,temperature=.6,top_p=.95,top_k=0,
                                          max_new_tokens=remaining,stopping_criteria=stop,pad_token_id=tok.eos_token_id)
                new=output[0,ids.shape[1]:].tolist()
                closed=len(new)>=len(close) and new[-len(close):]==close
                if closed: new=new[:-len(close)]
                elif new and new[-1]==tok.eos_token_id: new=new[:-1]
                thought.extend(new)
                trace_parts.append(tok.decode(new,skip_special_tokens=True))
                ids=torch.cat([ids,torch.tensor([new],device='cuda',dtype=ids.dtype)],dim=1)
                mask=torch.ones_like(ids)
                if not closed: forced=True; break
                if segment<waits:
                    insert=tok.encode('\nWait, let me check the reasoning carefully.\n',add_special_tokens=False)
                    ids=torch.cat([ids,torch.tensor([insert],device='cuda',dtype=ids.dtype)],dim=1)
                    trace_parts.append(tok.decode(insert,skip_special_tokens=True))
                    mask=torch.ones_like(ids);actual_waits+=1;inserted_tokens+=len(insert)
            ids=torch.cat([ids,torch.tensor([close],device='cuda',dtype=ids.dtype)],dim=1);mask=torch.ones_like(ids)
            with torch.inference_mode():
                output=model.generate(input_ids=ids,attention_mask=mask,do_sample=True,temperature=.6,top_p=.95,top_k=0,
                                      max_new_tokens=args.answer_tokens,pad_token_id=tok.eos_token_id)
            answer_ids=output[0,ids.shape[1]:].tolist()
            elapsed=time.perf_counter()-started
            thought_text=''.join(trace_parts)
            answer=tok.decode(answer_ids,skip_special_tokens=True)
            correct=grade(row['answer'],answer)
            record={'problem':problem,'unique_id':row['unique_id'],'subject':row['subject'],'level':row['level'],
                    'condition':name,'gold':row['answer'],'thought':thought_text,'answer':answer,'correct':correct,
                    'input_tokens':int(encoded['attention_mask'].sum()),'thought_tokens':len(thought),
                    'answer_tokens':len(answer_ids),'injected_waits':actual_waits,
                    'injected_tokens':inserted_tokens,'closing_tokens':len(close),
                    'forced_close':forced,'elapsed_seconds':elapsed}
            tmp=file.with_suffix('.tmp'); tmp.write_text(json.dumps(record,ensure_ascii=False),encoding='utf8'); tmp.replace(file)
            print(problem,name,'pensamiento',len(thought),'wait',actual_waits,'correcto',correct,flush=True)

if __name__=='__main__': main()
