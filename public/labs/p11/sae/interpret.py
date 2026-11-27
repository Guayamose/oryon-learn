import json, os, hashlib, sys
from pathlib import Path
import numpy as np
import torch
from torch import nn
import torch.nn.functional as F
from transformers import AutoTokenizer, AutoModelForCausalLM
from huggingface_hub import hf_hub_download
sys.dont_write_bytecode=True
from autor18_sae_reader import ResidualReader

quick=os.environ.get('P11_SAE_QUICK')=='1'
root=Path(os.environ.get('P11_SAE_ROOT','p11-sae'))
meta=json.loads((root/'extraction.json').read_text(encoding='utf-8'))
device='cuda' if torch.cuda.is_available() else 'cpu';torch.set_num_threads(2)
prepare_only=os.environ.get('P11_FEATURE_PREP_ONLY')=='1'
result_path=root/'training-results.json'
if not result_path.exists() and prepare_only:
 records=sorted((root/'training-records').glob('*.json'));assert records
 result_path=records[-1]
results=json.loads(result_path.read_text(encoding='utf-8'))
matches=[r for r in results if r['kind']=='topk' and r['features']==3072 and r['k']==32]
assert len(matches)==1 and matches[0]['training_identity']['tokens_sha256']==meta['train_ids_sha256']
assert matches[0]['training_identity']['activation_sha256']==meta['activation_sha256']
sae_path=root/matches[0]['checkpoint_file']
checkpoint_hash=hashlib.sha256(sae_path.read_bytes()).hexdigest()
assert checkpoint_hash==matches[0]['checkpoint_sha256']
state=torch.load(sae_path,weights_only=True,map_location='cpu')
nt=min(meta['train_tokens'],4096 if quick else 32768);nv=meta['validation_tokens']
number=3 if quick else 100
identity={'algorithm':'feature-preparation-v1','checkpoint_sha256':checkpoint_hash,
 'train_ids_sha256':meta['train_ids_sha256'],'validation_ids_sha256':meta['validation_ids_sha256'],
 'activation_sha256':meta['activation_sha256'],'samples_train':nt,'samples_validation':nv,'number':number}
prep_path=root/'feature-preparation.json'
if prep_path.exists():
 prep=json.loads(prep_path.read_text(encoding='utf-8'));assert prep['identity']==identity
 selected=np.asarray(prep['features'],dtype=np.int64)
 train_examples=prep['examples_train'];pairs=prep['validation_pairs'];histograms=prep['histograms']
 assert len(selected)==len(train_examples)==len(pairs)==len(histograms)==number
 print('preparación existente validada',number,prep['device'],flush=True)
else:
 def sha256_file(path):
  h=hashlib.sha256()
  with path.open('rb') as f:
   for block in iter(lambda:f.read(8*1024*1024),b''):h.update(block)
  return h.hexdigest()
 for split in ('train','validation'):
  assert sha256_file(root/f'{split}-residual.f16')==meta['activation_sha256'][split]
  assert sha256_file(root/f'{split}-ids.i32')==meta[f'{split}_ids_sha256']
 class SAE(nn.Module):
  def __init__(self):
   super().__init__();self.encoder=nn.Linear(768,3072);self.decoder=nn.Linear(3072,768,bias=False);self.bias=nn.Parameter(torch.zeros(768))
  def encode(self,x):
   z=F.relu(self.encoder(x-self.bias));v,i=z.topk(32,dim=-1);return torch.zeros_like(z).scatter(-1,i,v)
 sae=SAE().to(device);sae.load_state_dict(state['state_dict']);sae.eval()
 mean=state['mean'].to(device);scale=state['scale']
 train=ResidualReader(root/'train-residual.f16',meta['train_tokens'])
 validation=ResidualReader(root/'validation-residual.f16',meta['validation_tokens'])
 def activations(data,n,features=None):
  out=[]
  with torch.inference_mode():
   for start in range(0,n,1024):
    x=torch.tensor(np.array(data.read(start,min(start+1024,n)),dtype=np.float32),device=device)
    z=sae.encode((x-mean)/scale)
    if features is not None:z=z[:,features]
    out.append(z.cpu().numpy().astype(np.float16))
  return np.concatenate(out)
 tr=activations(train,nt)
 # La selección usa solo entrenamiento; validación no participa.
 counts_train=(tr>0).sum(0)
 eligible=np.where(counts_train>=5)[0]
 assert len(eligible)>=number, f'Solo {len(eligible)} latentes con cinco activaciones en entrenamiento'
 selected=eligible[np.argsort(-counts_train[eligible],kind='stable')[:number]]
 va=activations(validation,nv,torch.as_tensor(selected,device=device,dtype=torch.long))
 train.close();validation.close()
 gpt_tok=AutoTokenizer.from_pretrained('openai-community/gpt2',revision=meta['revision'],local_files_only=False)
 train_ids=np.memmap(root/'train-ids.i32',dtype='<i4',mode='r',shape=(meta['train_tokens'],))
 val_ids=np.memmap(root/'validation-ids.i32',dtype='<i4',mode='r',shape=(meta['validation_tokens'],))
 def context(ids,pos):
  begin=max((pos//128)*128,pos-12);return gpt_tok.decode(ids[begin:pos+1].tolist())
 train_examples=[];pairs=[];histograms=[]
 gen=np.random.default_rng(1818)
 for feature_position,index in enumerate(selected):
  top=np.argsort(tr[:,index])[-5:][::-1];train_examples.append([context(train_ids,int(i)) for i in top])
  vmax=max(float(np.max(va[:,feature_position])),1e-8)
  count,edges=np.histogram(va[:,feature_position],bins=16,range=(0,vmax))
  histograms.append({'counts':count.tolist(),'edges':edges.tolist()})
  high_candidates=np.where(va[:,feature_position]>0)[0];low=np.where(va[:,feature_position]==0)[0]
  assert len(high_candidates)>=8 and len(low)>=8, f'Latente {int(index)}: validación insuficiente para ocho pares; no se filtra ni sustituye'
  high=high_candidates[np.argsort(va[high_candidates,feature_position])[-8:]]
  chosen=gen.choice(low,size=8,replace=False)
  pairs.append([(context(val_ids,int(h)),context(val_ids,int(l))) for h,l in zip(high,chosen)])
 prep={'identity':identity,'device':device,'features':selected.tolist(),'examples_train':train_examples,
       'validation_pairs':pairs,'histograms':histograms}
 tmp=prep_path.with_suffix('.tmp');tmp.write_text(json.dumps(prep,ensure_ascii=False,indent=2),encoding='utf8');tmp.replace(prep_path)
 del tr,va,sae,train_ids,val_ids
 print('preparación guardada',number,device,flush=True)
if prepare_only:
 print('Preparación terminada; Qwen y la evaluación aún no se han ejecutado.',flush=True)
 raise SystemExit(0)
gpt_tok=AutoTokenizer.from_pretrained('openai-community/gpt2',revision=meta['revision'],local_files_only=False)
qrepo='Qwen/Qwen2.5-0.5B-Instruct';qrev='7ae557604adf67be50417f59c2c2f167def9a775'
qweights=hf_hub_download(qrepo,'model.safetensors',revision=qrev,local_files_only=False)
h=hashlib.sha256()
with open(qweights,'rb') as stream:
 for block in iter(lambda:stream.read(8*1024*1024),b''):h.update(block)
assert h.hexdigest()=='fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'
qt=AutoTokenizer.from_pretrained(qrepo,revision=qrev,local_files_only=False);qt.padding_side='left';qt.truncation_side='left'
qm=AutoModelForCausalLM.from_pretrained(qrepo,revision=qrev,local_files_only=False,torch_dtype=torch.float16 if device=='cuda' else torch.float32).to(device).eval()
precision=str(next(qm.parameters()).dtype)
device_label=torch.cuda.get_device_name() if device=='cuda' else 'CPU'
def chat(content):return qt.apply_chat_template([{'role':'user','content':content}],tokenize=False,add_generation_prompt=True)
examples_hash=hashlib.sha256(json.dumps(train_examples,ensure_ascii=False).encode('utf-8')).hexdigest()
progress_path=root/'explanations-progress.json'
explanation_snapshots=root/'explanation-records';explanation_snapshots.mkdir(exist_ok=True)
records=sorted(explanation_snapshots.glob('*.json'))
source=records[-1] if records else progress_path if progress_path.exists() else None
if source:
 progress=json.loads(source.read_text(encoding='utf-8'))
 assert progress['checkpoint_sha256']==checkpoint_hash and progress['features']==selected.tolist()
 assert progress['train_ids_sha256']==meta['train_ids_sha256'] and progress['validation_ids_sha256']==meta['validation_ids_sha256']
 assert progress['predictor']==qrepo+'@'+qrev and progress['device']==device and progress['device_label']==device_label and progress['precision']==precision
 assert progress['examples_hash']==examples_hash
 explanations=progress['explanations']
else:explanations=[]
for i in range(len(explanations),number):
 examples=train_examples[i]
 prompt=chat('Describe briefly what these text endings have in common. Give one concise hypothesis, in English.\n'+'\n'.join(f'{j+1}. {s}' for j,s in enumerate(examples)))
 batch=qt(prompt,add_special_tokens=False,return_tensors='pt').to(device)
 with torch.inference_mode():out=qm.generate(**batch,max_new_tokens=48,do_sample=False,pad_token_id=qt.eos_token_id)
 explanations.append(qt.decode(out[0,batch['input_ids'].shape[1]:],skip_special_tokens=True).strip())
 assert explanations[-1],f'Explicación vacía para latente {int(selected[i])}'
 progress={'checkpoint_sha256':checkpoint_hash,'features':selected.tolist(),'examples_hash':examples_hash,'predictor':qrepo+'@'+qrev,'device':device,'device_label':device_label,'precision':precision,'train_ids_sha256':meta['train_ids_sha256'],
  'validation_ids_sha256':meta['validation_ids_sha256'],'explanations':explanations}
 target=explanation_snapshots/f'{len(explanations):04d}.json';tmp=explanation_snapshots/f'{len(explanations):04d}.{os.getpid()}.tmp'
 with tmp.open('x',encoding='utf-8') as stream:
  json.dump(progress,stream,ensure_ascii=False);stream.flush();os.fsync(stream.fileno())
 assert not target.exists();tmp.rename(target)
 print('explanation',i+1,'/',number,flush=True)
assert all(explanations)
from safetensors import safe_open
weight_path=hf_hub_download('openai-community/gpt2','model.safetensors',revision=meta['revision'],local_files_only=False)
with safe_open(weight_path,framework='pt',device='cpu') as f:embedding=f.get_tensor('wte.weight').float()
indices=torch.as_tensor(selected,dtype=torch.long)
directions=state['state_dict']['decoder.weight'][:,indices].float()
projection=embedding@directions
top_tokens=[[gpt_tok.decode([int(t)]) for t in projection[:,i].topk(10).indices] for i in range(number)]
aid=qt.encode('A',add_special_tokens=False);bid=qt.encode('B',add_special_tokens=False)
assert len(aid)==len(bid)==1
def evaluate(explanations_to_use,tag):
 prompts=[];truth=[]
 for i,explanation in enumerate(explanations_to_use):
  for j,(high,low) in enumerate(pairs[i]):
   first,second=(high,low) if j%2==0 else (low,high);truth.append(j%2==0)
   prompts.append(chat('A feature is described as: '+explanation+'\nWhich text ending better matches the feature? Reply with A or B.\nA: '+first+'\nB: '+second+'\nAnswer:'))
 for prompt in prompts:
  prefix=qt.encode(prompt,add_special_tokens=False)
  assert len(prefix)<=512, 'El prompt excede el contexto de evaluación; no truncar una explicación o ejemplo en silencio'
  assert qt.encode(prompt+'A',add_special_tokens=False)==prefix+aid
  assert qt.encode(prompt+'B',add_special_tokens=False)==prefix+bid
 fingerprint=hashlib.sha256(json.dumps({'prompts':prompts,'truth':truth,'predictor':qrepo+'@'+qrev,'device':device,'device_label':device_label,'precision':precision},ensure_ascii=False).encode('utf-8')).hexdigest()
 directory=root/f'autointerpret-score-{tag}';directory.mkdir(exist_ok=True)
 records=sorted(directory.glob('*.json'))
 if records:
  previous=json.loads(records[-1].read_text(encoding='utf-8'));assert previous['fingerprint']==fingerprint
  correct=previous['correct']
 else:correct=[]
 assert len(correct)<=len(prompts) and (len(correct)%8==0 or len(correct)==len(prompts))
 with torch.inference_mode():
  for start in range(len(correct),len(prompts),8):
   inputs=qt(prompts[start:start+8],add_special_tokens=False,padding=True,truncation=True,max_length=512,return_tensors='pt').to(device)
   logits=qm(**inputs,use_cache=False,logits_to_keep=1).logits[:,-1];choice=(logits[:,aid[0]]>logits[:,bid[0]]).cpu().tolist()
   correct.extend([a==b for a,b in zip(choice,truth[start:start+8])])
   target=directory/f'{len(correct):06d}.json';tmp=directory/f'{len(correct):06d}.{os.getpid()}.tmp'
   with tmp.open('x',encoding='utf-8') as stream:
    json.dump({'fingerprint':fingerprint,'correct':correct},stream);stream.flush();os.fsync(stream.fileno())
   assert not target.exists();tmp.rename(target)
 return correct
real=evaluate(explanations,'real');shuffled=evaluate(explanations[1:]+explanations[:1],'shuffled')
out={'features':selected.tolist(),'examples_train':train_examples,'validation_pairs':pairs,'explanations':explanations,'histograms':histograms,
 'top_linear_unembedding_tokens':top_tokens,
 'actual_correct':real,'shuffled_correct':shuffled,'accuracy':float(np.mean(real)),'shuffled_accuracy':float(np.mean(shuffled)),
 'predictor':qrepo+'@'+qrev,'device':device,'device_label':device_label,'precision':precision,'preparation_device':prep['device'],'examples_hash':examples_hash,'samples_train':nt,'samples_validation':nv,'quick':quick}
root.joinpath('autointerpret-qwen05.json').write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
print('accuracy',out['accuracy'],'shuffled',out['shuffled_accuracy'],flush=True)
