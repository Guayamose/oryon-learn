"""Barrido reproducible de LoRA, rsLoRA y ajuste completo con evaluación separada.

Requiere torch, transformers, datasets y huggingface_hub. ORYON_QUICK=1 reduce
datos y actualizaciones. ORYON_HPARAM_SAMPLES admite respuestas JSON del Dataset
Viewer para la prueba corta; sin esa variable se usan revisiones fijadas.
"""
import gc, hashlib, json, math, os, random, re, sys
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlencode

import torch
from torch import nn
from torch.nn import functional as F
from datasets import load_dataset
from transformers import AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
SAMPLES = os.getenv('ORYON_HPARAM_SAMPLES', '')
OUT = Path(os.getenv('ORYON_HPARAM_DIR', './oryon-lora-hparams'))
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
MODEL = 'Qwen/Qwen2.5-0.5B-Instruct' if QUICK else 'Qwen/Qwen2.5-0.5B'
REV = '7ae557604adf67be50417f59c2c2f167def9a775' if QUICK else '060db6499f32faf8b98477b0a26969ef7d8b9987'
SOURCES = {
 'gsm-train': ('openai/gsm8k','main','train','740312add88f781978c0658806c59bc2815b9866'),
 'gsm-test': ('openai/gsm8k','main','test','740312add88f781978c0658806c59bc2815b9866'),
 'wiki-validation': ('Salesforce/wikitext','wikitext-2-raw-v1','validation','b08601e04326c79dfdd32d625aee71d232d685c3'),
 'wiki-test': ('Salesforce/wikitext','wikitext-2-raw-v1','test','b08601e04326c79dfdd32d625aee71d232d685c3'),
 'arc-validation': ('allenai/ai2_arc','ARC-Easy','validation','210d026faf9955653af8916fad021475a3f00453'),
 'arc-test': ('allenai/ai2_arc','ARC-Easy','test','210d026faf9955653af8916fad021475a3f00453'),
}
SEED = 1717
CONTEXT = 512
RANKS = [4, 16, 64]
LRS = [5e-5, 2e-4] if QUICK else [5e-5, 2e-4, 8e-4]
FULL_LRS = [1e-5, 5e-5] if QUICK else [1e-5, 5e-5, 2e-4]
ALPHA = 16
MAX_UPDATES = 2 if QUICK else int(os.getenv('ORYON_HPARAM_UPDATES', '100'))
if MAX_UPDATES < 1: raise ValueError('El número de actualizaciones debe ser positivo')
torch.set_num_threads(1)

def digest_bytes(raw): return hashlib.sha256(raw).hexdigest()
def digest(value): return digest_bytes(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8'))
def file_hash(path):
 h=hashlib.sha256()
 with open(path,'rb') as f:
  for block in iter(lambda:f.read(1024*1024),b''): h.update(block)
 return h.hexdigest()

def rows(name, limit):
 dataset, config, split, revision = SOURCES[name]
 if SAMPLES:
  if not QUICK: raise ValueError('Las muestras del visor solo se admiten en modo corto')
  path=Path(SAMPLES)/(name+'.json'); raw=path.read_bytes(); obj=json.loads(raw)
  items=[x['row'] for x in obj['rows'][:limit]]
  metadata={'kind':'Dataset Viewer','dataset':dataset,'config':config,'split':split,
            'sha256':digest_bytes(raw),'selection':'primeras filas','rows_used':len(items),
            'url':'https://datasets-server.huggingface.co/rows?'+urlencode({'dataset':dataset,'config':config,'split':split,'offset':0,'length':len(obj['rows'])})}
 else:
  if OFFLINE: raise ValueError('Sin red, usa ORYON_HPARAM_SAMPLES en modo corto')
  items=[]
  for row in load_dataset(dataset,config,split=split,revision=revision,streaming=True):
   items.append(row)
   if len(items)>=limit: break
  metadata={'kind':'Hugging Face streaming','dataset':dataset,'config':config,'split':split,
            'revision':revision,'selection':'primeras filas','rows_sha256':digest(items)}
 if not items: raise ValueError('Sin datos para '+name)
 return items,metadata

def plain(tok,text):
 special={i for i,t in tok.added_tokens_decoder.items() if t.special}
 markers=[t.content for t in tok.added_tokens_decoder.values() if t.special and t.content]
 if any(x in text for x in markers): raise ValueError('El texto contiene una grafía de control')
 ids=tok.encode(text,add_special_tokens=False)
 if any(i in special for i in ids): raise ValueError('El texto produjo un control')
 if tok.decode(ids,skip_special_tokens=False,clean_up_tokenization_spaces=False)!=text: raise ValueError('Sin ida y vuelta exacta')
 return ids

def encode_gsm(tok,row):
 prefix_text='Question: '+row['question']+'\nAnswer:'
 prefix=plain(tok,prefix_text)
 whole=plain(tok,prefix_text+' '+row['answer'])
 if whole[:len(prefix)]!=prefix: raise ValueError('Frontera ambigua entre pregunta y respuesta')
 target=whole[len(prefix):]+[tok.eos_token_id]
 ids=prefix+target
 if len(ids)>CONTEXT or not prefix: raise ValueError('Ejemplo fuera de contexto')
 return {'ids':ids,'labels':[-100]*len(prefix)+target,'question':row['question'],'answer':row['answer']}

def prepare(tok):
 ntrain=4 if QUICK else int(os.getenv('ORYON_HPARAM_TRAIN','2048'))
 nval=4 if QUICK else int(os.getenv('ORYON_HPARAM_VAL','128'))
 ntest=4 if QUICK else int(os.getenv('ORYON_HPARAM_TEST','128'))
 if min(ntrain,nval,ntest)<1: raise ValueError('Tamaños de muestra inválidos')
 # La separación se fija antes de filtrar; ningún elemento de validación entra en train.
 train_boundary=16 if QUICK else max(2*ntrain, ntrain+256)
 val_boundary=8 if QUICK else max(4*nval, nval+64)
 raw_train,mt=rows('gsm-train',train_boundary+val_boundary)
 def convert(items,want):
  out=[]
  for row in items:
   try: out.append(encode_gsm(tok,row))
   except ValueError: continue
   if len(out)==want: break
  if len(out)<want: raise ValueError('No hay suficientes ejemplos válidos en la partición fijada')
  return out
 train=convert(raw_train[:train_boundary],ntrain)
 val=convert(raw_train[train_boundary:train_boundary+val_boundary],nval)
 raw_test,mtest=rows('gsm-test',max(ntest*4,ntest))
 test=convert(raw_test,ntest)
 def keys(group): return [digest(' '.join(x['question'].split()).casefold()) for x in group]
 fingerprints=[keys(train),keys(val),keys(test)]
 if any(len(x)!=len(set(x)) for x in fingerprints) or any(set(fingerprints[i])&set(fingerprints[j]) for i in range(3) for j in range(i)):
  raise ValueError('Hay instrucciones idénticas entre o dentro de particiones')
 others={}; metadata={'gsm-train':mt,'gsm-test':mtest}
 for name in ('wiki-validation','wiki-test','arc-validation','arc-test'):
  others[name],metadata[name]=rows(name,80 if QUICK and name.startswith('wiki') else 4 if QUICK else 800 if name.startswith('wiki') else 128)
 def norm(text):return ' '.join(text.split()).casefold()
 wiki_val={norm(x['text']) for x in others['wiki-validation'] if x.get('text','').strip()}
 original=len(others['wiki-test'])
 others['wiki-test']=[x for x in others['wiki-test'] if not x.get('text','').strip() or norm(x['text']) not in wiki_val]
 metadata['wiki-test']['excluded_exact_overlap_rows']=original-len(others['wiki-test'])
 arc_val={norm(x['question']) for x in others['arc-validation']}
 original=len(others['arc-test'])
 others['arc-test']=[x for x in others['arc-test'] if norm(x['question']) not in arc_val]
 metadata['arc-test']['excluded_exact_overlap_rows']=original-len(others['arc-test'])
 return {'train':train,'val':val,'test':test,'others':others,'metadata':metadata,'fingerprints':fingerprints}

def example_loss(model,row):
 ids=torch.tensor([row['ids']],dtype=torch.long,device=DEVICE)
 labels=torch.tensor(row['labels'][1:],dtype=torch.long,device=DEVICE)
 logits=model(input_ids=ids,use_cache=False).logits[0,:-1].float()
 count=int((labels!=-100).sum())
 if not count: raise ValueError('Sin tokens de respuesta')
 return F.cross_entropy(logits,labels,ignore_index=-100,reduction='sum'),count

@torch.inference_mode()
def domain_nll(model,rows):
 model.eval(); total=0.; count=0
 for row in rows:
  loss,n=example_loss(model,row);total+=float(loss);count+=n
 result=total/count
 if not math.isfinite(result):raise ValueError('Pérdida no finita')
 return {'nats_per_token':result,'assistant_tokens':count,'examples':len(rows)}

@torch.inference_mode()
def wiki_bpb(model,tok,rows):
 text='\n'.join(x['text'] for x in rows if x.get('text','').strip())[:2048 if QUICK else 24000]
 if not text: raise ValueError('WikiText vacío')
 tokens=plain(tok,text); ids=[tok.eos_token_id]+tokens; total=0.; count=0
 for first in range(1,len(ids),CONTEXT//2):
  end=min(first+CONTEXT//2,len(ids)); start=max(0,end-CONTEXT)
  x=torch.tensor([ids[start:end]],device=DEVICE); logits=model(input_ids=x,use_cache=False).logits[0].float()
  positions=torch.arange(first-start-1,end-start-1,device=DEVICE); target=torch.tensor(ids[first:end],device=DEVICE)
  total+=float(F.cross_entropy(logits[positions],target,reduction='sum'));count+=len(target)
 if count!=len(tokens): raise AssertionError('Cada token de WikiText debe puntuarse una vez')
 return {'nats':total,'tokens':count,'utf8_bytes':len(text.encode('utf-8')),'bits_per_byte':total/(math.log(2)*len(text.encode('utf-8'))),'text_sha256':digest_bytes(text.encode('utf-8'))}

def encode_pair(tok,context,choice):
 spaces=len(context)-len(context.rstrip())
 if spaces: choice=context[-spaces:]+choice;context=context[:-spaces]
 prefix=plain(tok,context); whole=plain(tok,context+choice)
 if whole[:len(prefix)]!=prefix: raise ValueError('Frontera de tokenización ambigua')
 target=whole[len(prefix):]
 if not target: raise ValueError('Opción vacía')
 return prefix or [tok.eos_token_id],target

@torch.inference_mode()
def arc_accuracy(model,tok,rows):
 correct=0; scored=0; rejected=0
 for row in rows:
  labels=row['choices']['label']; options=row['choices']['text']; context='Question: '+row['question']+'\nAnswer:'
  try:
   pairs=[encode_pair(tok,context,' '+choice) for choice in options]
   if any(p!=pairs[0][0] for p,_ in pairs):raise ValueError('Prefijos distintos')
   max_target=max(len(t) for _,t in pairs)
   if max_target>=CONTEXT:raise ValueError('Opción demasiado larga')
   scores=[]
   for prefix,target in pairs:
    prefix=prefix[-(CONTEXT-max_target):]; seq=prefix+target[:-1]
    logits=model(input_ids=torch.tensor([seq],device=DEVICE),use_cache=False).logits[0].float()
    positions=torch.arange(len(prefix)-1,len(prefix)-1+len(target),device=DEVICE)
    indices=torch.tensor(target,device=DEVICE)
    scores.append(float(F.log_softmax(logits[positions],dim=-1)[torch.arange(len(target),device=DEVICE),indices].sum()))
   correct+=int(max(range(len(scores)),key=scores.__getitem__)==labels.index(row['answerKey']));scored+=1
  except (ValueError,KeyError,IndexError):rejected+=1
 if not scored:raise ValueError('ARC no contiene ejemplos puntuables')
 return {'correct':correct,'total':scored,'accuracy':correct/scored,'rejected':rejected,'protocol':'ARC-Easy cloze, suma log p, cero ejemplos, como l08'}

def extract_number(text):
 matches=re.findall(r'[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?',text)
 return str(Decimal(matches[-1].replace(',','')).normalize()) if matches else None

@torch.inference_mode()
def gsm_accuracy(model,tok,rows):
 model.eval(); outcomes=[]; limit=64 if QUICK else 256
 for row in rows:
  prefix=plain(tok,'Question: '+row['question']+'\nAnswer:')
  if len(prefix)+limit>model.config.max_position_embeddings:raise ValueError('Generación excede el contexto')
  generated=model.generate(input_ids=torch.tensor([prefix],device=DEVICE),do_sample=False,max_new_tokens=limit,
                           eos_token_id=tok.eos_token_id,pad_token_id=tok.eos_token_id,use_cache=True)[0,len(prefix):].tolist()
  text=tok.decode(generated,skip_special_tokens=True)
  pred=extract_number(text); expected=extract_number(row['answer'].split('####')[-1])
  if expected is None:raise ValueError('GSM8K sin respuesta numérica explícita')
  outcomes.append({'prediction':pred,'expected':expected,'correct':pred==expected,'tokens':len(generated),
                   'stopped':bool(generated and generated[-1]==tok.eos_token_id)})
 return {'correct':sum(x['correct'] for x in outcomes),'total':len(outcomes),
         'accuracy':sum(x['correct'] for x in outcomes)/len(outcomes),'items':outcomes,
         'protocol':'GSM8K zero-shot greedy; último número explícito, sin ejecutar código; no es el protocolo de dos ejemplos de l08'}

class LoRALinear(nn.Module):
 def __init__(self,base,rank,mode):
  super().__init__();self.base=base;self.rank=rank
  self.a=nn.Parameter(torch.empty(rank,base.in_features,device=base.weight.device,dtype=torch.float32))
  self.b=nn.Parameter(torch.zeros(base.out_features,rank,device=base.weight.device,dtype=torch.float32))
  nn.init.kaiming_uniform_(self.a,a=math.sqrt(5))
  self.scale=ALPHA/(rank if mode=='lora' else math.sqrt(rank))
 def forward(self,x):
  return self.base(x)+(F.linear(F.linear(x.float(),self.a),self.b)*self.scale).to(x.dtype)

def inject(model,rank,mode):
 for p in model.parameters():p.requires_grad_(False)
 count=0
 for layer in model.model.layers:
  for owner,names in ((layer.self_attn,('q_proj','k_proj','v_proj','o_proj')),(layer.mlp,('up_proj','down_proj','gate_proj'))):
   for name in names:
    old=getattr(owner,name)
    if not isinstance(old,nn.Linear):raise ValueError('Proyección no lineal')
    wrapped=LoRALinear(old,rank,mode);setattr(owner,name,wrapped);count+=wrapped.a.numel()+wrapped.b.numel()
 return count

def load_model():
 if DEVICE.type=='cuda' and not torch.cuda.is_bf16_supported():raise RuntimeError('Este barrido requiere bfloat16 en CUDA')
 dtype=torch.bfloat16 if DEVICE.type=='cuda' else torch.float32
 model=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE,dtype=dtype,attn_implementation='sdpa').to(DEVICE)
 model.config.use_cache=False
 return model

def train(config,data):
 torch.manual_seed(SEED)
 if DEVICE.type=='cuda':torch.cuda.manual_seed_all(SEED)
 model=load_model()
 if config['mode']=='full':
  for p in model.parameters():p.requires_grad_(True)
  trainable=sum(p.numel() for p in model.parameters())
 else:trainable=inject(model,config['rank'],config['mode'])
 if DEVICE.type=='cuda':
  if config['mode']!='full':model.enable_input_require_grads()
  model.gradient_checkpointing_enable()
 params=[p for p in model.parameters() if p.requires_grad]
 opt=torch.optim.AdamW(params,lr=config['lr'],weight_decay=0.)
 order=list(range(len(data['train'])));random.Random(SEED).shuffle(order)
 tokens=0;processed=0;model.train()
 for step in range(MAX_UPDATES):
  opt.zero_grad(set_to_none=True); count=0
  for j in range(2):
   row=data['train'][order[(step*2+j)%len(order)]]
   loss,n=example_loss(model,row);loss.backward();count+=n;processed+=len(row['ids'])
  for p in params:
   if p.grad is not None:p.grad.div_(count)
  nn.utils.clip_grad_norm_(params,1.);opt.step();tokens+=count
 model.eval();del opt,params
 return model,{'updates':MAX_UPDATES,'processed_tokens':processed,'supervised_tokens':tokens,
               'trainable_parameters':trainable,'unique_examples_used':len(set(order[(step*2+j)%len(order)] for step in range(MAX_UPDATES) for j in range(2))),
               'available_examples':len(order),'order':order}

def evaluate(model,tok,data,split):
 key='validation' if split=='val' else 'test'
 return {'domain':domain_nll(model,data[split]),'wiki':wiki_bpb(model,tok,data['others']['wiki-'+key]),
         'arc':arc_accuracy(model,tok,data['others']['arc-'+key])}

def release():
 gc.collect()
 if DEVICE.type=='cuda':torch.cuda.empty_cache()

def write_atomic(path,obj):
 tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(obj,ensure_ascii=False,indent=2)+'\n',encoding='utf-8');os.replace(tmp,path)

def main():
 OUT.mkdir(parents=True,exist_ok=True)
 tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
 data=prepare(tok)
 settings={'protocol_version':2,'model':MODEL,'revision':REV,'quick':QUICK,'seed':SEED,'context':CONTEXT,'ranks':RANKS,
           'lrs':LRS,'full_lrs':FULL_LRS,'alpha':ALPHA,'updates':MAX_UPDATES,'microbatch':1,'accumulation':2,
           'optimizer':'AdamW','weight_decay':0.,'clip':1.,'dataset':data['metadata'],'fingerprints':data['fingerprints'],
           'dtype':'bfloat16' if DEVICE.type=='cuda' else 'float32','device':str(DEVICE),'torch':str(torch.__version__),
           'python':sys.version.split()[0]}
 identity=digest(settings);progress_path=OUT/'hparam-progress.json'
 if progress_path.exists():
  progress=json.loads(progress_path.read_text(encoding='utf-8'))
  if progress['identity']!=identity:raise ValueError('El progreso pertenece a otro protocolo')
 else:progress={'identity':identity,'settings':settings,'baseline':None,'runs':[],'selected_configs':None,'selected_test':{}}
 if progress['baseline'] is None:
  model=load_model();progress['baseline']={'val':evaluate(model,tok,data,'val')}
  del model;release();write_atomic(progress_path,progress)
 configs=[{'mode':mode,'rank':r,'lr':lr} for mode in ('lora','rslora') for r in RANKS for lr in LRS]
 configs += [{'mode':'full','rank':None,'lr':lr} for lr in FULL_LRS]
 for config in configs:
  if any(x['config']==config for x in progress['runs']):continue
  model,training=train(config,data)
  run={'config':config,'training':training,'validation':evaluate(model,tok,data,'val')}
  progress['runs'].append(run);del model;release();write_atomic(progress_path,progress)
  print('Validación',config,run['validation'],flush=True)
 # Test ya se leyó para filtrar coincidencias; congela elecciones antes de evaluarlo.
 if progress.get('selected_configs') is None:
  progress['selected_configs']={}
  for mode in ('lora','rslora','full'):
   candidates=[x for x in progress['runs'] if x['config']['mode']==mode]
   if not candidates:raise ValueError('Falta un método del barrido')
   chosen=min(candidates,key=lambda x:x['validation']['domain']['nats_per_token'])
   progress['selected_configs'][mode]=chosen['config']
  write_atomic(progress_path,progress)
 # Test solo para los tres ajustes ya elegidos por NLL de validación, más la base.
 if 'test' not in progress['baseline']:
  model=load_model();progress['baseline']['test']=evaluate(model,tok,data,'test')
  progress['baseline']['test']['gsm_accuracy']=gsm_accuracy(model,tok,data['test'])
  del model;release();write_atomic(progress_path,progress)
 for mode in ('lora','rslora','full'):
  if mode in progress['selected_test']:continue
  config=progress['selected_configs'][mode]
  selected=next(x for x in progress['runs'] if x['config']==config)
  model,training=train(selected['config'],data)
  repeat=domain_nll(model,data['val'])
  if abs(repeat['nats_per_token']-selected['validation']['domain']['nats_per_token'])>0.005:
   raise AssertionError('La repetición no reproduce la selección en validación')
  test=evaluate(model,tok,data,'test');test['gsm_accuracy']=gsm_accuracy(model,tok,data['test'])
  progress['selected_test'][mode]={'config':selected['config'],'repeated_validation':repeat,
                                  'training':training,'test':test}
  del model;release();write_atomic(progress_path,progress)
 result={**progress,'limitations':'Una muestra y una semilla no establecen una tendencia. La selección usa NLL de validación; test no elige configuraciones. WikiText bpb y ARC-Easy son proxies parciales, no ausencia general de olvido. Primeras filas no son representativas.'}
 write_atomic(OUT/'hparam-report.json',result)
 print('Informe:',OUT/'hparam-report.json',flush=True)

if __name__=='__main__':main()
