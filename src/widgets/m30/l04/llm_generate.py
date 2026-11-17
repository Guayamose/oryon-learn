import json,os,re,random,collections,sys,urllib.request
import numpy as np,torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from pathlib import Path
from scipy.stats import beta
MODEL='Qwen/Qwen2.5-1.5B-Instruct'; REVISION='989aa7980e4cf806f80c7fef2b1adb7bc71aa306'; N=int(os.environ.get('ORYON_N','300')); B=int(os.environ.get('ORYON_BATCH','4')); S=4
rng=random.Random(2026)
dataset=Path(os.environ.get('ORYON_SQUAD','dev-v1.1.json'))
if not dataset.exists(): urllib.request.urlretrieve('https://rajpurkar.github.io/SQuAD-explorer/dataset/dev-v1.1.json',dataset)
raw=json.loads(dataset.read_text(encoding='utf8'))
# One question per paragraph: reduce repeated contexts, still a fixed convenience corpus.
rows=[]
for article in raw['data']:
 for p in article['paragraphs']:
  if len(p['context'].split())>300: continue
  q=p['qas'][0]; rows.append((p['context'],q['question'],[a['text'] for a in q['answers']]))
rng.shuffle(rows); rows=rows[:N]
torch.manual_seed(2026); torch.cuda.manual_seed_all(2026)
tok=AutoTokenizer.from_pretrained(MODEL,revision=REVISION,padding_side='left'); model=AutoModelForCausalLM.from_pretrained(MODEL,revision=REVISION,dtype=torch.float16).to('cuda').eval(); model.generation_config.pad_token_id=tok.eos_token_id

def norm(s):
 s=s.lower(); s=re.sub(r'[^\w\s]',' ',s); s=re.sub(r'\b(a|an|the)\b',' ',s); return ' '.join(s.split())
result=[]
for start in range(0,len(rows),B):
 batch=rows[start:start+B]; prompts=[]
 for context,q,answers in batch:
  messages=[{'role':'system','content':'Answer the question using the passage. Give only a short answer, with no explanation.'},{'role':'user','content':f'Passage: {context}\nQuestion: {q}\nShort answer:'}]
  prompts.append(tok.apply_chat_template(messages,tokenize=False,add_generation_prompt=True))
 inp=tok(prompts,return_tensors='pt',padding=True,truncation=True,max_length=700).to('cuda')
 with torch.inference_mode():
  out=model.generate(**inp,do_sample=True,temperature=.7,top_p=.9,max_new_tokens=24,num_return_sequences=S)
 new=tok.batch_decode(out[:,inp.input_ids.shape[1]:],skip_special_tokens=True)
 for j,(_,q,answers) in enumerate(batch):
  candidates=new[j*S:(j+1)*S]; normalized=[norm(v) for v in candidates]; counts=collections.Counter(normalized); best=max(counts,key=lambda x:(counts[x],-normalized.index(x))); chosen=candidates[normalized.index(best)]
  result.append({'question':q,'references':answers,'candidates':candidates,'answer':chosen,'agreement':counts[best]/S,'correct_exact':bool(best and best in {norm(a) for a in answers})})
 print('done',len(result),'/',len(rows),flush=True)
Path(os.environ.get('ORYON_OUT','llm_outputs.json')).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
print('accuracy',np.mean([r['correct_exact'] for r in result]),flush=True)
