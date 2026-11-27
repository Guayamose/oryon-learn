"""Sondeo de verosimilitud textual, no prueba de pertenencia al preentrenamiento."""
import hashlib
import json
import os
import re
from pathlib import Path

import numpy as np
import torch
from peft import PeftModel
from huggingface_hub import hf_hub_download
from transformers import AutoModelForCausalLM, AutoTokenizer

ROOT = Path(os.environ['P08_L04_DIR'])
OUT = Path(os.environ.get('P08_FINAL_DIR', 'p08-final'))
OUT.mkdir(parents=True, exist_ok=True)
MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REV = '7ae557604adf67be50417f59c2c2f167def9a775'
BASE_SHA256 = 'fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'
ADAPTER = ROOT / 'adaptadores/r64-att-0.0002'
train = [r['evidence'] for r in json.loads((ROOT/'train.json').read_text(encoding='utf8'))]
test = [r['text'] for r in json.loads((ROOT/'test.json').read_text(encoding='utf8'))]
rows = [('train', i, text) for i,text in enumerate(train)] + [('test', i, text) for i,text in enumerate(test)]
tok = AutoTokenizer.from_pretrained(MODEL, revision=REV, local_files_only=True)

def file_sha(p):
 h=hashlib.sha256()
 with Path(p).open('rb') as f:
  for chunk in iter(lambda:f.read(8*1024*1024),b''): h.update(chunk)
 return h.hexdigest()

@torch.no_grad()
def score(model, text):
 ids = tok(text, return_tensors='pt', add_special_tokens=False)['input_ids'].to('cuda')
 if ids.shape[1] < 2: return None
 logits = model(input_ids=ids, use_cache=False).logits[:, :-1].float()
 return float(logits.log_softmax(-1).gather(-1, ids[:, 1:, None]).mean())

def main():
 base_weights = hf_hub_download(MODEL,'model.safetensors',revision=REV,local_files_only=True)
 if file_sha(base_weights) != BASE_SHA256: raise ValueError('La huella de la base no coincide')
 manifest={'model':MODEL,'revision':REV,'base_weights_sha256':BASE_SHA256,'adapter_sha256':file_sha(ADAPTER/'adapter_model.safetensors'),
           'train_sha256':file_sha(ROOT/'train.json'),'test_sha256':file_sha(ROOT/'test.json'),
           'script_sha256':file_sha(Path(__file__)),'metric':'media log-probabilidad por token sin primer token'}
 manifest_path=OUT/'likelihood-manifest.json'
 if manifest_path.exists() and json.loads(manifest_path.read_text(encoding='utf8')) != manifest:
  raise ValueError('El manifiesto ha cambiado')
 manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
 partial=OUT/'likelihood.jsonl'
 existing=[]
 if partial.exists():
  with partial.open(encoding='utf8') as f:
   for line in f:
    if not line.endswith('\n'): raise ValueError('Última línea incompleta en la traza')
    existing.append(json.loads(line))
 if len(existing)>len(rows) or any((r['split'],r['id']) != (s,i) for r,(s,i,_) in zip(existing,rows)):
  raise ValueError('Filas desalineadas')
 base=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=torch.bfloat16,device_map='cuda',local_files_only=True)
 model=PeftModel.from_pretrained(base,ADAPTER).eval()
 with partial.open('a',encoding='utf8') as f:
  for index in range(len(existing),len(rows)):
   split,i,text=rows[index]
   with model.disable_adapter(): baseline=score(model,text)
   adjusted=score(model,text)
   entry={'split':split,'id':i,'base':baseline,'sft':adjusted,'words':len(re.findall(r'\w+',text.casefold()))}
   f.write(json.dumps(entry)+'\n'); f.flush(); os.fsync(f.fileno())
   existing.append(entry)
   if index%50==0: print(index,'/',len(rows),flush=True)
 summary={}
 for split in ('train','test'):
  valid=[r for r in existing if r['split']==split and r['base'] is not None and r['sft'] is not None]
  differences=np.array([r['sft']-r['base'] for r in valid])
  summary[split]={'n':len(valid),'mean_delta':float(differences.mean()),'median_delta':float(np.median(differences)),
                  'note':'textos de distintas poblaciones; comparación descriptiva, no prueba de contaminación'}
 path=OUT/'likelihood-summary.json'
 temporary=path.with_suffix('.json.tmp')
 with temporary.open('w',encoding='utf8') as f:
  json.dump({'manifest':manifest,'summary':summary},f,ensure_ascii=False,indent=2);f.flush();os.fsync(f.fileno())
 os.replace(temporary,path)
 print(json.dumps(summary,ensure_ascii=False),flush=True)

if __name__=='__main__': main()
