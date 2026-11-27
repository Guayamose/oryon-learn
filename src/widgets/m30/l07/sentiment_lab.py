"""CheckList pequeña de sentimiento y exactitud SST-2, con un modelo público fijado."""
import hashlib,json,os,urllib.request
from pathlib import Path
import numpy as np
import pandas as pd
import torch
from transformers import AutoTokenizer,AutoModelForSequenceClassification

MODEL='distilbert/distilbert-base-uncased-finetuned-sst-2-english'
REV='714eb0fa89d2f80546fda750413ed43d93601a13'
DATA_REV='8d51e7e4887a4caaa95b3fbebbf53c0490b58bbb'
SHA='fb00fe008f6828f86ba2beda8415a4cf5da0c884f21c5f238c87131b5aa19529'
path=Path(os.environ.get('SST2_FILE','sst2-validation.parquet'))
if not path.exists():
 url=f'https://huggingface.co/datasets/stanfordnlp/sst2/resolve/{DATA_REV}/data/validation-00000-of-00001.parquet?download=true'
 urllib.request.urlretrieve(url,path)
actual=hashlib.sha256(path.read_bytes()).hexdigest()
if actual!=SHA: raise ValueError(f'SHA-256 inesperado: {actual}')
data=pd.read_parquet(path)
names=['Alex','Sam','Maya','Jordan','Avery','Taylor']
templates={
 'positive':'{name} says the film is wonderful.',
 'negative':'{name} says the film is awful.',
 'negation':'{name} says the film is not wonderful.',
 'bad':'{name} says the film is bad.',
 'not_bad':'{name} says the film is not bad.',
 'boring':'{name} says the film is boring.',
 'never_boring':'{name} says the film is never boring.',
 'not_only':'{name} says the film is not only good but great.',
}
sentences=[template.format(name=name) for name in names for template in templates.values()]
tok=AutoTokenizer.from_pretrained(MODEL,revision=REV)
device='cuda' if torch.cuda.is_available() else 'cpu'
model=AutoModelForSequenceClassification.from_pretrained(MODEL,revision=REV).to(device).eval()
positive=next(i for i,name in model.config.id2label.items() if name.upper()=='POSITIVE')
def predict(texts):
 values=[]
 for i in range(0,len(texts),64):
  batch=tok(list(texts[i:i+64]),padding=True,truncation=True,return_tensors='pt').to(device)
  with torch.inference_mode(): p=model(**batch).logits.softmax(1)[:,positive].cpu().numpy()
  values.extend(p.tolist())
 return values
probs=predict(sentences);rows=[]
for i,name in enumerate(names):
 values=probs[len(templates)*i:len(templates)*(i+1)]
 rows.append({'name':name,**dict(zip(templates,values))})
valid=predict(data['sentence'].tolist());labels=data['label'].to_numpy()
accuracy=float(np.mean((np.array(valid)>=.5)==labels))
mft_positive=sum(r[k]<.5 for r in rows for k in ['positive','not_only']);mft_negative=sum(r[k]>=.5 for r in rows for k in ['negative','bad','boring'])
direction=sum(r['negation']>=r['positive'] for r in rows)+sum(r['not_bad']<=r['bad'] for r in rows)+sum(r['never_boring']<=r['boring'] for r in rows)
invariance=sum((r[k]>=.5)!=(rows[0][k]>=.5) for r in rows[1:] for k in templates)
out={'model':MODEL,'revision':REV,'data_revision':DATA_REV,'data_sha256':SHA,'n_validation':len(data),'accuracy':accuracy,'templates':templates,'rows':rows,'failures':{'mft_positive':mft_positive,'mft_negative':mft_negative,'direction':direction,'invariance':invariance}}
Path('sentiment-results.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
print('SST-2 validación',len(data),'exactitud',accuracy,flush=True)
print('fallos',out['failures'],'denominadores MFT positivos 12, negativos 18, DIR 18, INV 40',flush=True)
for row in rows: print(row,flush=True)
