"""Juez independiente del primer pase: clasifica 30 eventos del orquestador."""
import json,re
from pathlib import Path
import torch
ROOT=Path('.')
def run(model,tok):
 candidates=json.loads((ROOT/'component-traces.json').read_text(encoding='utf8'))['components']
 cases=json.loads((ROOT/'orchestrator-results.json').read_text(encoding='utf8'))
 path=ROOT/'component_judge.json';out=json.loads(path.read_text(encoding='utf8')) if path.exists() else []
 done={x['id'] for x in out}
 for item in candidates:
  if item['id'] in done:continue
  index=int(item['id'].split('-',1)[0]);events=cases[index]['multi']['events']
  context='\n'.join(name+': '+event['text'] for name,event in zip(('split','branch0','branch1','synthesis'),events))
  prompt=('Classify the most visible failure in the target component, using the trace. '
          'SYSTEM: incomplete execution or failure of the decomposition contract. '
          'INTERACTION: information lost or miscommunicated between components. '
          'VERIFICATION: unsupported inference, contradiction or malformed citation. '
          'UNKNOWN: insufficient evidence. Reply with exactly one category.\nQuestion: '+item['question']+
          '\nReference: '+item['reference']+'\nTarget: '+item['node']+'\nTrace:\n'+context)
  chat=tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=False,add_generation_prompt=True)
  batch=tok(chat,return_tensors='pt').to('cuda')
  with torch.no_grad():result=model.generate(**batch,max_new_tokens=6,do_sample=False,pad_token_id=tok.eos_token_id)
  raw=tok.decode(result[0,batch['input_ids'].shape[1]:],skip_special_tokens=True).strip()
  match=re.match(r'^(SYSTEM|INTERACTION|VERIFICATION|UNKNOWN)\b',raw,re.I)
  out.append({'id':item['id'],'raw':raw,'label':match.group(1).upper() if match else None,
              'input_tokens':int(batch['input_ids'].shape[1]),'output_tokens':int(result.shape[1]-batch['input_ids'].shape[1])})
  path.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf8')
  print('component judge',len(out),item['id'],raw,flush=True)

if __name__=='__main__':
 from transformers import AutoTokenizer,AutoModelForCausalLM,BitsAndBytesConfig
 name='Qwen/Qwen2.5-7B-Instruct';rev='a09a35458c702b33eeacc393d103063234e8bc28'
 tok=AutoTokenizer.from_pretrained(name,revision=rev)
 cfg=BitsAndBytesConfig(load_in_4bit=True,bnb_4bit_quant_type='nf4',bnb_4bit_compute_dtype=torch.float16)
 model=AutoModelForCausalLM.from_pretrained(name,revision=rev,quantization_config=cfg,device_map={'':0},dtype=torch.float16).eval()
 run(model,tok)
