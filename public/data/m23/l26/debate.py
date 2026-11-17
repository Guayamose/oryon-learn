import json,re,decimal,collections,random,time
from pathlib import Path

def numeric(s):
    m=re.search(r'(?:####|final\s*:)\s*\$?\s*([-+]?\d[\d,]*(?:\.\d+)?)',s,re.I)
    if not m:return None
    try:return str(decimal.Decimal(m.group(1).replace(',','')).normalize())
    except decimal.InvalidOperation:return None

def letter(s):
    m=re.search(r'final\s*:\s*([A-D])\b',s,re.I)
    return m.group(1).upper() if m else None

def majority(values):
    valid=[x for x in values if x is not None]
    if not valid:return None
    c=collections.Counter(valid);return next(v for v in valid if c[v]==max(c.values()))

def compare_case(question,kind,gold,call,budget=4096):
    parse=numeric if kind=='numeric' else letter
    suffix='Conclude with exactly FINAL: followed by the numeric answer.' if kind=='numeric' else 'Conclude with exactly FINAL: followed by A, B, C or D.'
    results={}
    for mode in ('debate','voto','revision'):
        used=0;events=[]
        def ask(prompt,seed):
            nonlocal used
            # call calcula los tokens de entrada antes de generar y devuelve None si
            # incluso con un token de salida superaría el presupuesto restante.
            result=call(prompt,budget-used,seed)
            if result is None:return None
            text,inputs,outputs=result
            assert inputs+outputs<=budget-used
            used+=inputs+outputs;events.append({'prompt':prompt,'text':text,'input_tokens':inputs,'output_tokens':outputs})
            return text
        prompt=question+'\n'+suffix
        if mode=='debate':
            prior=[]
            for round_no in range(3):
                new=[]
                for agent in range(3):
                    extra='' if round_no==0 else '\nOther proposed answers:\n'+'\n'.join(prior)+'\nReview independently and revise if needed.'
                    text=ask(prompt+extra,260000+round_no*3+agent)
                    if text is not None:new.append(text)
                if not new:break
                prior=new
            answer=majority([parse(x) for x in prior])
        elif mode=='voto':
            samples=[]
            for i in range(9):
                text=ask(prompt,261000+i)
                if text is None:break
                samples.append(parse(text))
            answer=majority(samples)
        else:
            first=ask(prompt,262000)
            second=ask(prompt+'\nYour draft:\n'+(first or '')+'\nCheck independently and revise.',262001) if first else None
            answer=parse(second or first or '')
        results[mode]={'answer':answer,'correct':answer==gold if answer is not None else False,'tokens':used,'events':events,'budget':budget}
    return results

if __name__=='__main__':
 import sys,torch,pandas as pd,requests,io
 from transformers import AutoTokenizer,AutoModelForCausalLM,BitsAndBytesConfig
 root=Path('multiagent-lab');root.mkdir(exist_ok=True)
 gsm=root/'gsm8k-test.jsonl';mmlu=root/'mmlu-computer-science.parquet'
 sources=[('https://raw.githubusercontent.com/openai/grade-school-math/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/test.jsonl',gsm),('https://huggingface.co/datasets/cais/mmlu/resolve/c30699e8356da336a370243923dbaf21066bb9fe/high_school_computer_science/test-00000-of-00001.parquet',mmlu)]
 for url,path in sources:
  if not path.exists():r=requests.get(url,timeout=90);r.raise_for_status();path.write_bytes(r.content)
 rows=[]
 for item in [json.loads(s) for s in gsm.read_text(encoding='utf8').splitlines()][:10]:rows.append((item['question'],'numeric',numeric('#### '+item['answer'].split('####')[-1])))
 for _,item in pd.read_parquet(mmlu).head(10).iterrows():
  question=item['question']+'\n'+'\n'.join(f'{chr(65+i)}: {c}' for i,c in enumerate(item['choices']))
  rows.append((question,'letter',chr(65+int(item['answer']))))
 name='Qwen/Qwen2.5-7B-Instruct';rev='a09a35458c702b33eeacc393d103063234e8bc28';tok=AutoTokenizer.from_pretrained(name,revision=rev)
 quant=BitsAndBytesConfig(load_in_4bit=True,bnb_4bit_quant_type='nf4',bnb_4bit_compute_dtype=torch.float16)
 model=AutoModelForCausalLM.from_pretrained(name,revision=rev,quantization_config=quant,device_map={'':0},dtype=torch.float16).eval()
 def call(prompt,remaining,seed):
  chat=tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=False,add_generation_prompt=True)
  batch=tok(chat,return_tensors='pt').to('cuda');n=batch['input_ids'].shape[1]
  if remaining<=n:return None
  torch.manual_seed(seed);limit=min(128,remaining-n)
  with torch.no_grad():out=model.generate(**batch,max_new_tokens=limit,do_sample=True,temperature=.7,top_p=.95,pad_token_id=tok.eos_token_id)
  generated=out[0,n:];return tok.decode(generated,skip_special_tokens=True),n,int(len(generated))
 path=root/'debate.json';records=json.loads(path.read_text(encoding='utf8')) if path.exists() else []
 for i in range(len(records),len(rows)):
  question,kind,gold=rows[i];start=time.perf_counter();result=compare_case(question,kind,gold,call)
  records.append({'index':i,'question':question,'kind':kind,'gold':gold,'seconds':time.perf_counter()-start,'results':result})
  path.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8');print(i,{k:(v['correct'],v['tokens']) for k,v in result.items()},flush=True)
 rng=random.Random(26)
 for kind in ('numeric','letter'):
  subset=[r for r in records if r['kind']==kind]
  for baseline in ('voto','revision'):
   delta=[int(r['results']['debate']['correct'])-int(r['results'][baseline]['correct']) for r in subset]
   boots=sorted(sum(rng.choice(delta) for _ in delta)/len(delta) for _ in range(2000))
   print(kind,baseline,'diferencia pareada',sum(delta)/len(delta),'IC',boots[49],boots[1949])
