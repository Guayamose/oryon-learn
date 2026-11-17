"""Debate, voto y revisión con idéntico número de tokens procesados."""
import collections,decimal,json,random,re,time
from pathlib import Path
import pandas as pd
import torch
ROOT=Path('multiagent-lab');ROOT.mkdir(parents=True,exist_ok=True)
def run(model,tok,pilot_callback=None):
    gsm=[json.loads(s) for s in (ROOT/'gsm8k-test.jsonl').read_text(encoding='utf8').splitlines()][:10]
    table=pd.read_parquet(ROOT/'mmlu-computer-science.parquet').head(10)
    cases=[(r['question'],'numeric',r['answer'].split('####')[-1].strip().replace(',','')) for r in gsm]
    for _,r in table.iterrows():
        q=r['question']+'\n'+'\n'.join(f'{chr(65+i)}: {c}' for i,c in enumerate(r['choices']))
        cases.append((q,'letter',chr(65+int(r['answer']))))
    filler=tok.encode(' .',add_special_tokens=False);assert len(filler)==1
    def parse(text,kind):
        pattern=r'FINAL\s*:\s*\$?\s*([-+]?\d[\d,]*(?:\.\d+)?)' if kind=='numeric' else r'FINAL\s*:\s*([A-D])\b'
        m=re.search(pattern,text,re.I)
        if not m:return None
        if kind=='letter':return m.group(1).upper()
        try:return str(decimal.Decimal(m.group(1).replace(',','')).normalize())
        except decimal.InvalidOperation:return None
    def majority(xs):
        xs=[x for x in xs if x is not None]
        if not xs:return None
        count=collections.Counter(xs);return next(x for x in xs if count[x]==max(count.values()))
    def ask_batch(prompt,seed,events,count):
        chat=tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=False,add_generation_prompt=True)
        ids=tok(chat,add_special_tokens=True)['input_ids'];meaningful=len(ids)
        if meaningful>512:raise ValueError(f'Prompt {meaningful} excede el presupuesto fijo')
        ids=filler*(512-meaningful)+ids
        inputs=torch.tensor([ids],device='cuda');torch.manual_seed(seed);torch.cuda.synchronize();started=time.perf_counter()
        with torch.no_grad():out=model.generate(input_ids=inputs,attention_mask=torch.ones_like(inputs),
             max_new_tokens=64,min_new_tokens=64,do_sample=True,temperature=.7,top_p=.95,
             num_return_sequences=count,pad_token_id=tok.eos_token_id)
        torch.cuda.synchronize();elapsed=time.perf_counter()-started
        assert out.shape[0]==count and out.shape[1]-512==64
        texts=[]
        for generated in out[:,512:]:
            text=tok.decode(generated,skip_special_tokens=True).strip();texts.append(text)
            events.append({'text':text,'input_tokens':512,'meaningful_input_tokens':meaningful,
                           'filler_tokens':512-meaningful,'output_tokens':64,'batch_size':count,'batch_seed':seed,
                           'batch_seconds':elapsed})
        return texts
    path=ROOT/'debate_fixed.json';records=json.loads(path.read_text(encoding='utf8')) if path.exists() else []
    for index in range(len(records),len(cases)):
        case_started=time.perf_counter();question,kind,gold=cases[index];gold_norm=str(decimal.Decimal(gold).normalize()) if kind=='numeric' else gold
        suffix='Finish with FINAL: followed by the numeric answer.' if kind=='numeric' else 'Finish with FINAL: followed by A, B, C or D.'
        prompt=question+'\n'+suffix;results={}
        for mode in ('debate','voto','revision'):
            events=[]
            if mode=='debate':
                previous=[]
                for round_no in range(3):
                    extra='' if not previous else '\nOther answers:\n'+'\n'.join(previous)+'\nReview independently.'
                    previous=ask_batch(prompt+extra,260000+round_no*3,events,3)
                answer=majority([parse(x,kind) for x in previous])
            elif mode=='voto':
                samples=ask_batch(prompt,261000,events,9)
                answer=majority([parse(x,kind) for x in samples])
            else:
                previous=ask_batch(prompt,262000,events,1)[0]
                for j in range(1,9):previous=ask_batch(prompt+'\nReview your previous answer:\n'+previous,262000+j,events,1)[0]
                answer=parse(previous,kind)
            tokens=sum(e['input_tokens']+e['output_tokens'] for e in events)
            assert len(events)==9 and tokens==5184
            results[mode]={'answer':answer,'correct':answer==gold_norm if answer is not None else False,
                           'tokens':tokens,'events':events}
        records.append({'index':index,'question':question,'kind':kind,'gold':gold_norm,'results':results,
                        'seconds':time.perf_counter()-case_started})
        path.write_text(json.dumps(records,ensure_ascii=False,indent=2),encoding='utf8')
        print('debate fijo',index,{m:r['correct'] for m,r in results.items()},
              'pico propio MiB',round(torch.cuda.max_memory_allocated()/2**20,1),flush=True)
        if index==3 and pilot_callback is not None:
            free,total=torch.cuda.mem_get_info()
            pilot_callback({'cases':4,'seconds':sum(r['seconds'] for r in records[:4]),
                            'peak_allocated_mib':torch.cuda.max_memory_allocated()/2**20,
                            'free_mib':free/2**20,'total_mib':total/2**20})
    rng=random.Random(26);summary={}
    for kind in ('numeric','letter'):
        subset=[r for r in records if r['kind']==kind];summary[kind]={}
        for baseline in ('voto','revision'):
            delta=[int(r['results']['debate']['correct'])-int(r['results'][baseline]['correct']) for r in subset]
            boots=sorted(sum(rng.choice(delta) for _ in delta)/len(delta) for _ in range(2000))
            summary[kind][baseline]={'difference':sum(delta)/len(delta),'ci':[boots[49],boots[1949]]}
    (ROOT/'debate_fixed_summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
    print('debate fijo resumen',summary,flush=True)

if __name__=='__main__':
    import hashlib,requests
    sources=[('gsm8k-test.jsonl','https://raw.githubusercontent.com/openai/grade-school-math/3101c7d5072418e28b9008a6636bde82a006892c/grade_school_math/data/test.jsonl','3730d312f6e3440559ace48831e51066acaca737f6eabec99bccb9e4b3c39d14'),('mmlu-computer-science.parquet','https://huggingface.co/datasets/cais/mmlu/resolve/c30699e8356da336a370243923dbaf21066bb9fe/high_school_computer_science/test-00000-of-00001.parquet','6e1b210896afc60f2ea3a1b011733b86dedd74690adce6ff0893346089f83252')]
    for name,url,digest in sources:
        p=ROOT/name
        if not p.exists():
            response=requests.get(url,timeout=90);response.raise_for_status();p.write_bytes(response.content)
        if hashlib.sha256(p.read_bytes()).hexdigest()!=digest:raise ValueError('Hash del conjunto inesperado')

if __name__=='__main__':
    from transformers import AutoTokenizer,AutoModelForCausalLM,BitsAndBytesConfig
    name='Qwen/Qwen2.5-7B-Instruct';revision='a09a35458c702b33eeacc393d103063234e8bc28'
    tokenizer=AutoTokenizer.from_pretrained(name,revision=revision)
    cfg=BitsAndBytesConfig(load_in_4bit=True,bnb_4bit_quant_type='nf4',bnb_4bit_compute_dtype=torch.float16)
    model=AutoModelForCausalLM.from_pretrained(name,revision=revision,quantization_config=cfg,device_map={'':0},dtype=torch.float16).eval()
    run(model,tokenizer)
