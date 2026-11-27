"""Compara IG de embeddings y rollout de atención en DistilBERT SST-2.
Uso: python transformer_compare.py [--text 'a good movie'] [--output results.json]
Requiere torch, transformers, scipy y captum; descarga el modelo fijado si falta.
"""
import argparse,json
from pathlib import Path
import numpy as np
import torch
from scipy.stats import spearmanr
from transformers import AutoModelForSequenceClassification,AutoTokenizer
from captum.attr import IntegratedGradients

parser=argparse.ArgumentParser();parser.add_argument('--text',default='a surprisingly engaging movie with a weak ending')
parser.add_argument('--output',default='transformer-attribution.json');args=parser.parse_args()
model_id='distilbert/distilbert-base-uncased-finetuned-sst-2-english'
revision='714eb0fa89d2f80546fda750413ed43d93601a13'
try:
    tokenizer=AutoTokenizer.from_pretrained(model_id,revision=revision,local_files_only=True)
    model=AutoModelForSequenceClassification.from_pretrained(model_id,revision=revision,local_files_only=True,attn_implementation='eager')
except OSError:
    tokenizer=AutoTokenizer.from_pretrained(model_id,revision=revision)
    model=AutoModelForSequenceClassification.from_pretrained(model_id,revision=revision,attn_implementation='eager')
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu');model.to(device).eval()
tokenized=tokenizer(args.text,return_tensors='pt',return_special_tokens_mask=True,truncation=True,max_length=64)
special=tokenized.pop('special_tokens_mask').to(device);inputs={k:v.to(device) for k,v in tokenized.items()}
ids=inputs['input_ids'];mask=inputs['attention_mask']
with torch.no_grad():
    result=model(**inputs,output_attentions=True);target=int(result.logits.argmax(1).item())
    original=model.distilbert.embeddings.word_embeddings(ids).detach()
base=torch.zeros_like(original);base[special.bool()]=original[special.bool()]
def forward_embeddings(z):
    return model(inputs_embeds=z,attention_mask=mask.expand(z.shape[0],-1)).logits[:,target]

steps=64;gradients=[]
for alpha in torch.linspace(0,1,steps+1,device=device):
    z=(base+alpha*(original-base)).detach().requires_grad_(True)
    value=forward_embeddings(z).sum();gradients.append(torch.autograd.grad(value,z)[0].detach())
g=torch.stack(gradients);g[0]*=.5;g[-1]*=.5
own=(original-base)*g.sum(0)/steps
cap=IntegratedGradients(forward_embeddings).attribute(original,baselines=base,n_steps=65,
        method='riemann_trapezoid',internal_batch_size=8)
with torch.no_grad():difference=float((forward_embeddings(original)-forward_embeddings(base)).item())
attr=own.sum(dim=-1)[0].cpu().numpy();sequence=ids.shape[1]
roll=torch.eye(sequence,device=device)
for attention in result.attentions:
    A=attention[0].mean(dim=0);A=A+torch.eye(sequence,device=device);A=A/A.sum(dim=-1,keepdim=True)
    roll=A@roll
rollout=roll[0].detach().cpu().numpy()
keep=(special[0].cpu().numpy()==0)&(mask[0].cpu().numpy()!=0)
corr=spearmanr(np.abs(attr[keep]),rollout[keep]).statistic
payload={'text':args.text,'model_revision':revision,'tokens':tokenizer.convert_ids_to_tokens(ids[0].tolist()),
    'predicted_label':model.config.id2label[target],'ig_signed':attr.tolist(),'attention_rollout_cls':rollout.tolist(),
    'special_mask':special[0].cpu().tolist(),'spearman_abs_ig_vs_rollout':None if not np.isfinite(corr) else float(corr),
    'delta_logit':difference,'own_residual':float(own.sum().item()-difference),
    'captum_residual':float(cap.sum().item()-difference),'ig_max_difference':float(torch.max(torch.abs(own-cap)).item())}
output=Path(args.output);output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(json.dumps(payload,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(payload,ensure_ascii=False,indent=2))
