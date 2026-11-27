"""Interpretación reanudable con Qwen2.5-7B-Instruct GGUF Q4_K_M local."""
import argparse,hashlib,json,os,time
from pathlib import Path
import requests

parser=argparse.ArgumentParser()
parser.add_argument('phase',choices=['explain','real','shuffled','assemble'])
parser.add_argument('--start',type=int,default=0)
parser.add_argument('--end',type=int,default=100)
args=parser.parse_args()
assert 0<=args.start<=args.end<=100
root=Path(os.environ.get('P11_SAE_ROOT','p11-sae'))
base=os.environ.get('P11_LLM_BASE','http://127.0.0.1:11441').rstrip('/')
repo='Qwen/Qwen2.5-7B-Instruct-GGUF'
revision='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
model_id='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
model_hashes=['dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
              '539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a']
prep_file=root/'feature-preparation.json'
prep=json.loads(prep_file.read_text(encoding='utf8'))
assert prep['identity']['number']==len(prep['features'])==100
meta=json.loads((root/'extraction.json').read_text(encoding='utf8'))
results=json.loads((root/'training-results.json').read_text(encoding='utf8'))
selected_model=next(r for r in results if r['kind']=='topk' and r['features']==3072 and r['k']==32)
assert prep['identity']['checkpoint_sha256']==selected_model['checkpoint_sha256']
assert prep['identity']['activation_sha256']==meta['activation_sha256']
assert prep['identity']['train_ids_sha256']==meta['train_ids_sha256']
assert prep['identity']['validation_ids_sha256']==meta['validation_ids_sha256']
assert hashlib.sha256((root/selected_model['checkpoint_file']).read_bytes()).hexdigest()==selected_model['checkpoint_sha256']
prep_sha=hashlib.sha256(prep_file.read_bytes()).hexdigest()
identity={'protocol':'qwen7b-q4-grammar-ab-v2','repo':repo,'revision':revision,
          'model_id':model_id,'model_sha256':model_hashes,'preparation_sha256':prep_sha,
          'temperature':0,'top_k':0,'top_p':1.,'min_p':0.,'cache_prompt':False,
          'max_description_tokens':128,'pairs_per_feature':8}
score_protocol={'name':'top50-con-respaldo-forzado-v1','neutral_n_probs':50,
                'fallback_n_probs':1,'option_ids':[32,33],
                'fallback':'gramática de una sola opción, logprob original del token elegido'}
folder=root/'qwen7-interpretation';folder.mkdir(exist_ok=True)
identity_file=folder/'identity.json'
if identity_file.exists():assert json.loads(identity_file.read_text(encoding='utf8'))==identity
else:
 tmp=identity_file.with_suffix(f'.{os.getpid()}.tmp')
 with tmp.open('x',encoding='utf8') as stream:
  json.dump(identity,stream,indent=2);stream.flush();os.fsync(stream.fileno())
 tmp.rename(identity_file)
if args.phase!='assemble':
 models=requests.get(base+'/v1/models',timeout=20);models.raise_for_status()
 assert model_id in [row['id'] for row in models.json()['data']]
def post(endpoint,payload):
 start=time.monotonic()
 response=requests.post(base+endpoint,json=payload,timeout=180);response.raise_for_status()
 return response.json(),time.monotonic()-start
def template(user):
 response,_=post('/apply-template',{'messages':[{'role':'user','content':user}]})
 return response['prompt']
def complete(prompt,n,**options):
 response,elapsed=post('/completion',{'prompt':prompt,'n_predict':n,'temperature':0,
   'top_k':0,'top_p':1.,'min_p':0.,'repeat_penalty':1.,'presence_penalty':0.,
   'frequency_penalty':0.,'cache_prompt':False,**options})
 assert not response.get('truncated',False)
 return response,elapsed
def save(path,obj):
 tmp=path.with_suffix(f'.{os.getpid()}.tmp')
 with tmp.open('x',encoding='utf8') as stream:
  json.dump(obj,stream,ensure_ascii=False,indent=2);stream.flush();os.fsync(stream.fileno())
 assert not path.exists();tmp.rename(path)
explain_dir=folder/'explanations';explain_dir.mkdir(exist_ok=True)
if args.phase=='explain':
 for i in range(args.start,args.end):
  dest=explain_dir/f'{i:03d}.json'
  if dest.exists():continue
  examples=prep['examples_train'][i]
  prompt=template('Describe briefly what these text endings have in common. Give one concise hypothesis, in English.\n'
                  +'\n'.join(f'{j+1}. {x}' for j,x in enumerate(examples)))
  response,elapsed=complete(prompt,128)
  explanation=response['content'].strip();assert explanation
  save(dest,{'identity':identity,'index':i,'feature':prep['features'][i],
             'explanation':explanation,'seconds':elapsed,'stop_type':response.get('stop_type'),
             'timings':response.get('timings')})
  print('explicación',i+1,'/ 100',flush=True)
elif args.phase in ('real','shuffled'):
 paths=[explain_dir/f'{i:03d}.json' for i in range(100)]
 assert all(p.exists() for p in paths), 'Primero completa las 100 explicaciones.'
 explanation_records=[json.loads(p.read_text(encoding='utf8')) for p in paths]
 assert all(r['identity']==identity and r['index']==i for i,r in enumerate(explanation_records))
 explanations=[r['explanation'] for r in explanation_records]
 expl_sha=hashlib.sha256(json.dumps(explanations,ensure_ascii=False).encode('utf8')).hexdigest()
 destdir=folder/args.phase;destdir.mkdir(exist_ok=True)
 for i in range(args.start,args.end):
  dest=destdir/f'{i:03d}.json'
  if dest.exists():
   old=json.loads(dest.read_text(encoding='utf8'))
   assert old['identity']==identity and old['score_protocol']==score_protocol and old['explanations_sha256']==expl_sha
   continue
  description=explanations[i if args.phase=='real' else (i+1)%100]
  decisions=[]
  for j,(high,low) in enumerate(prep['validation_pairs'][i]):
   first,second=(high,low) if j%2==0 else (low,high)
   prompt=template('A feature is described as: '+description+
       '\nWhich text ending better matches the feature? Reply with A or B.\nA: '+first+'\nB: '+second+'\nAnswer:')
   response,elapsed=complete(prompt,1,grammar='root ::= "A" | "B"',n_probs=50)
   choice=response['content'].strip();assert choice in ('A','B')
   probabilities=response.get('completion_probabilities') or []
   top=probabilities[0].get('top_logprobs',[]) if probabilities else []
   logits={item['id']:item['logprob'] for item in top if item['id'] in (32,33)}
   fallbacks=[]
   for token_id,letter in ((32,'A'),(33,'B')):
    if token_id not in logits:
     forced,extra=complete(prompt,1,grammar=f'root ::= "{letter}"',n_probs=1)
     forced_probs=forced.get('completion_probabilities') or []
     if forced['content'].strip()!=letter or not forced_probs or forced_probs[0]['id']!=token_id:
      (folder/'last-score-error.json').write_text(json.dumps(forced,ensure_ascii=False,indent=2),encoding='utf8')
      raise ValueError('No se pudo recuperar el logprob del token forzado')
     logits[token_id]=forced_probs[0]['logprob'];elapsed+=extra;fallbacks.append(letter)
   if len(logits)!=2 or (abs(logits[32]-logits[33])>1e-7 and (choice=='A')!=(logits[32]>logits[33])):
    (folder/'last-score-error.json').write_text(json.dumps(response,ensure_ascii=False,indent=2),encoding='utf8')
    raise ValueError('No se pudo verificar la decisión A/B a partir de logprobs')
   truth='A' if j%2==0 else 'B'
   decisions.append({'choice':choice,'truth':truth,'correct':choice==truth,'logprob_a':logits[32],
                     'logprob_b':logits[33],'fallbacks':fallbacks,'seconds':elapsed,'timings':response.get('timings')})
  save(dest,{'identity':identity,'score_protocol':score_protocol,'explanations_sha256':expl_sha,'index':i,
             'feature':prep['features'][i],'decisions':decisions})
  print(args.phase,i+1,'/ 100',flush=True)
else:
 import numpy as np
 import torch
 from safetensors import safe_open
 from transformers import AutoTokenizer
 from huggingface_hub import hf_hub_download
 paths=[explain_dir/f'{i:03d}.json' for i in range(100)]
 assert all(p.exists() for p in paths)
 explanation_records=[json.loads(p.read_text(encoding='utf8')) for p in paths]
 assert all(r['identity']==identity and r['index']==i for i,r in enumerate(explanation_records))
 explanations=[r['explanation'] for r in explanation_records]
 expl_sha=hashlib.sha256(json.dumps(explanations,ensure_ascii=False).encode('utf8')).hexdigest()
 scores=[];all_decisions=[];fallback_count=0;score_seconds=0.
 for phase in ('real','shuffled'):
  files=[folder/phase/f'{i:03d}.json' for i in range(100)];assert all(p.exists() for p in files)
  records=[json.loads(p.read_text(encoding='utf8')) for p in files]
  assert all(r['identity']==identity and r['score_protocol']==score_protocol and r['index']==i and r['explanations_sha256']==expl_sha for i,r in enumerate(records))
  fallback_count+=sum(len(d['fallbacks']) for record in records for d in record['decisions'])
  score_seconds+=sum(d['seconds'] for record in records for d in record['decisions'])
  decisions=[decision for record in records for decision in record['decisions']]
  scores.append([decision['correct'] for decision in decisions])
  all_decisions.append([{key:decision[key] for key in ('choice','truth','logprob_a','logprob_b','fallbacks','seconds')} for decision in decisions])
 assert all(len(score)==800 for score in scores)
 meta=json.loads((root/'extraction.json').read_text(encoding='utf8'))
 results=json.loads((root/'training-results.json').read_text(encoding='utf8'))
 model=next(r for r in results if r['kind']=='topk' and r['features']==3072 and r['k']==32)
 checkpoint=root/model['checkpoint_file']
 assert hashlib.sha256(checkpoint.read_bytes()).hexdigest()==model['checkpoint_sha256']==prep['identity']['checkpoint_sha256']
 state=torch.load(checkpoint,map_location='cpu',weights_only=True)
 weights=hf_hub_download('openai-community/gpt2','model.safetensors',revision=meta['revision'])
 with safe_open(weights,framework='pt',device='cpu') as f:embedding=f.get_tensor('wte.weight').float()
 directions=state['state_dict']['decoder.weight'][:,torch.as_tensor(prep['features'],dtype=torch.long)].float()
 projection=embedding@directions
 tokenizer=AutoTokenizer.from_pretrained('openai-community/gpt2',revision=meta['revision'])
 top_tokens=[[tokenizer.decode([int(t)]) for t in projection[:,i].topk(10).indices] for i in range(100)]
 out={'features':prep['features'],'examples_train':prep['examples_train'],'validation_pairs':prep['validation_pairs'],
      'explanations':explanations,'histograms':prep['histograms'],'top_linear_unembedding_tokens':top_tokens,
      'actual_correct':scores[0],'shuffled_correct':scores[1],'accuracy':float(np.mean(scores[0])),
      'shuffled_accuracy':float(np.mean(scores[1])),'actual_decisions':all_decisions[0],'shuffled_decisions':all_decisions[1],
      'description_stop_types':[r.get('stop_type') for r in explanation_records],
      'description_token_counts':[r['timings']['predicted_n'] for r in explanation_records],
      'description_seconds':[r['seconds'] for r in explanation_records],
      'predictor':repo+'@'+revision+' Q4_K_M',
      'model_sha256':model_hashes,'score_protocol':score_protocol,'fallback_queries':fallback_count,'score_seconds':score_seconds,
      'preparation_device':prep['device'],'samples_train':prep['identity']['samples_train'],
      'samples_validation':prep['identity']['samples_validation'],'quick':False}
 output=root/'autointerpret.json';tmp=output.with_suffix('.tmp')
 tmp.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf8');tmp.replace(output)
 print('accuracy',out['accuracy'],'shuffled',out['shuffled_accuracy'],flush=True)
