import argparse, glob, json, string, time
from pathlib import Path
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from datasets import Dataset, load_dataset

assert torch.cuda.is_available()
device='cuda'; torch.manual_seed(1806); np.random.seed(1806)
print('device',torch.cuda.get_device_name(),flush=True)
class Block(nn.Module):
 def __init__(self,d=32,h=4):
  super().__init__();self.norm1=nn.LayerNorm(d);self.attn=nn.MultiheadAttention(d,h,batch_first=True,dropout=0);self.norm2=nn.LayerNorm(d);self.ff=nn.Sequential(nn.Linear(d,4*d),nn.GELU(),nn.Linear(4*d,d))
 def forward(self,x):
  t=x.shape[1]; mask=torch.ones(t,t,dtype=torch.bool,device=x.device).triu(1)
  z=self.norm1(x);x=x+self.attn(z,z,z,attn_mask=mask,need_weights=False)[0];return x+self.ff(self.norm2(x))
def pe(t,d,dev):
 pos=torch.arange(t,device=dev)[:,None];freq=torch.exp(-np.log(10000)*torch.arange(0,d,2,device=dev)/d);angle=pos*freq
 out=torch.empty(t,d,device=dev);out[:,0::2]=torch.sin(angle);out[:,1::2]=torch.cos(angle);return out
class PosModel(nn.Module):
 def __init__(self,scheme):
  super().__init__();self.scheme=scheme;self.token=nn.Parameter(torch.zeros(32));self.block=Block();self.head=nn.Linear(32,2);self.pos=nn.Embedding(128,32) if scheme=='learned' else None
 def forward(self,t):
  p=self.pos(torch.arange(t,device=self.token.device)) if self.pos is not None else pe(t,32,self.token.device)
  return self.head(self.block((p+self.token)[None]))[0]
def labels(t):return ((torch.arange(t,device=device)//4)%2).long()
pos_results={}
for scheme in ('sinusoidal','learned'):
 torch.manual_seed(1806); model=PosModel(scheme).to(device); opt=torch.optim.AdamW(model.parameters(),lr=.003)
 for step in range(300):
  opt.zero_grad();logits=model(64);loss=F.cross_entropy(logits,labels(64));loss.backward();opt.step()
  if step%100==0: print('position',scheme,step,loss.item(),flush=True)
 with torch.no_grad():
  logits=model(128);ys=labels(128)
  result={'train64':F.cross_entropy(logits[:64],ys[:64]).item(),'extra64':F.cross_entropy(logits[64:],ys[64:]).item(),'accuracy_extra':(logits[64:].argmax(-1)==ys[64:]).float().mean().item()}
 pos_results[scheme]=result;print('position',scheme,result,flush=True);del model,opt

paths=glob.glob(str(Path.home()/'.cache/huggingface/datasets/Salesforce___wikitext/wikitext-2-raw-v1/**/wikitext-*.arrow'),recursive=True)
def load(split):
 match=[p for p in paths if p.endswith('wikitext-'+split+'.arrow')]
 ds=Dataset.from_file(match[0]) if len(match)==1 else load_dataset('Salesforce/wikitext','wikitext-2-raw-v1',split=split)
 return '\n'.join(r['text'] for r in ds)
alphabet='\n'+string.printable[:95]
alphabet=''.join(dict.fromkeys(alphabet)); lookup={ch:i for i,ch in enumerate(alphabet)}; fallback=lookup['?']
def encode(text,n):return torch.tensor([lookup.get(ch,fallback) for ch in text[:n]],dtype=torch.long)
train=encode(load('train'),120000);valid=encode(load('validation'),30000);assert len(train)>65 and len(valid)>65
class CharModel(nn.Module):
 def __init__(self,tied):
  super().__init__();self.emb=nn.Embedding(len(alphabet),32);self.pos=nn.Embedding(64,32);self.block=Block();self.norm=nn.LayerNorm(32);self.out=nn.Linear(32,len(alphabet),bias=False)
  nn.init.normal_(self.emb.weight,std=.02);nn.init.normal_(self.pos.weight,std=.02)
  with torch.no_grad():self.out.weight.copy_(self.emb.weight)
  if tied:self.out.weight=self.emb.weight
 def forward(self,x):
  return self.out(self.norm(self.block(self.emb(x)+self.pos(torch.arange(x.shape[1],device=x.device)))))
def batch(source,generator,n=16,t=64):
 starts=torch.randint(len(source)-t-1,(n,),generator=generator);ix=starts[:,None]+torch.arange(t+1)[None,:];seq=source[ix].to(device);return seq[:,:-1],seq[:,1:]
char_results={}; matrices=[]
for tied in (True,False):
 torch.manual_seed(1806);gen=torch.Generator().manual_seed(777);model=CharModel(tied).to(device);opt=torch.optim.AdamW(model.parameters(),lr=.001)
 params=sum(p.numel() for p in model.parameters())
 for step in range(200):
  x,y=batch(train,gen);opt.zero_grad();loss=F.cross_entropy(model(x).reshape(-1,len(alphabet)),y.reshape(-1));loss.backward();opt.step()
  if step%50==0:print('char',tied,step,loss.item(),flush=True)
 model.eval();vg=torch.Generator().manual_seed(444);total=0.
 with torch.no_grad():
  for _ in range(20):
   x,y=batch(valid,vg);total+=F.cross_entropy(model(x).reshape(-1,len(alphabet)),y.reshape(-1)).item()
  inp=model.emb.weight.detach().cpu().numpy().copy();out=model.out.weight.detach().cpu().numpy().copy()
  result={'params':params,'validation_loss':total/20,'embedding_norm':float(np.linalg.norm(inp))}
 char_results['tied' if tied else 'untied']=result; matrices.extend([inp,out]);print('char',tied,result,flush=True)
 del model,opt
combined=np.concatenate(matrices,axis=0);center=combined.mean(axis=0);_,sing,vt=np.linalg.svd(combined-center,full_matrices=False)
coords=[((m-center)@vt[:3].T).round(5).tolist() for m in matrices]
payload={'seed':1806,'alphabet':alphabet,'char':char_results,'position':pos_results,'coordinates':coords,'pca_variance_fraction':float((sing[:3]**2).sum()/(sing**2).sum()),'char_steps':200,'position_steps':300}
parser=argparse.ArgumentParser();parser.add_argument('--out',default='experiment-results.json');args=parser.parse_args()
dest=Path(args.out);dest.write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf-8');print('saved',dest,flush=True)
