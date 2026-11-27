"""Clasificador lineal sobre representaciones CLS congeladas de CodeBERT."""
import argparse, hashlib, json, random
from pathlib import Path
import numpy as np
import torch
from torch import nn
p=argparse.ArgumentParser();p.add_argument('--root',type=Path,required=True);p.add_argument('--features',type=Path,required=True);p.add_argument('--splits',type=Path,required=True)
p.add_argument('--partition',choices=['random','grouped_near','official_temporal','project','commit'],required=True);p.add_argument('--eligible',type=Path)
p.add_argument('--epochs',type=int,default=30);p.add_argument('--seeds',type=int,default=4);p.add_argument('--batch-size',type=int,default=128);p.add_argument('--output',type=Path,default=Path('codebert-results.json'));p.add_argument('--checkpoint',type=Path,default=Path('codebert-head-checkpoint.pt'));p.add_argument('--resume',action='store_true');p.add_argument('--predictions-prefix',type=Path);a=p.parse_args()
if min(a.epochs,a.seeds,a.batch_size)<1:p.error('Presupuestos deben ser positivos')
hashes={};labels=[]
for part in ('train','valid','test'):
 f=a.root/f'primevul_{part}.jsonl'
 with f.open('rb') as stream: hashes[f.name]=hashlib.file_digest(stream,'sha256').hexdigest()
 with f.open(encoding='utf-8') as stream: labels.extend(int(json.loads(line)['target']) for line in stream)
y=np.asarray(labels);assignment=json.loads(a.splits.read_text(encoding='utf-8'));meta=json.loads(a.features.with_suffix('.meta.json').read_text(encoding='utf-8'))
if assignment['source_sha256']!=hashes or meta['identity']['sources']!=hashes or meta['completed']!=len(y):raise ValueError('Fuentes o número de vectores no coinciden')
x=np.load(a.features,mmap_mode='r'); split=assignment['splits'][a.partition]
if x.ndim!=2 or len(x)!=len(y) or len(split)!=len(y):raise ValueError('Dimensiones incompatibles')
allowed=set(json.loads(a.eligible.read_text(encoding='utf-8'))) if a.eligible else set(range(len(y)))
parts={k:[i for i in range(len(y)) if i in allowed and split[i]==k] for k in ('train','valid','test')}
if any(len(set(y[ids]))<2 for ids in parts.values()):raise ValueError('Se requieren ambas clases en cada partición')
mask_path=a.features.with_suffix('.trunc.npy');truncation_by_split_class=None
if mask_path.exists():
 mask=np.load(mask_path,mmap_mode='r')
 if mask.shape!=(len(y),) or mask.dtype!=np.bool_ or int(mask.sum())!=meta['truncated']:raise ValueError('Máscara de truncamiento incompatible')
 truncation_by_split_class={part:{str(label):{'n':sum(int(y[i]==label) for i in ids),'truncated':sum(int(bool(mask[i]) and y[i]==label) for i in ids)} for label in (0,1)} for part,ids in parts.items()}
torch.set_num_threads(4);device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
def scores(model,ids):
 model.eval();out=[]
 with torch.no_grad():
  for i in range(0,len(ids),a.batch_size):
   v=torch.from_numpy(np.array(x[ids[i:i+a.batch_size]],copy=True)).to(device);out.extend(model(v).sigmoid().flatten().cpu().tolist())
 return np.asarray(out)
def ranked(y,s):
 order=np.argsort(-s,kind='stable'); sy=y[order];ss=s[order];tp=0;prev=0;ap=0.;best=(-1.,0.);i=0;positives=int(y.sum())
 while i<len(y):
  j=i+1
  while j<len(y) and ss[j]==ss[i]:j+=1
  tp+=int(sy[i:j].sum());ap+=(tp-prev)/positives*tp/j;prev=tp;f1=2*tp/(j+positives)
  if f1>best[0]:best=(f1,float(ss[i]))
  i=j
 return ap,best[1]
def wilson(success,n):
 if n==0:return None
 z=1.959963984540054;p=success/n;den=1+z*z/n;center=(p+z*z/(2*n))/den;half=z*np.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
 return [float(max(0,center-half)),float(min(1,center+half))]
def metrics(y,s,t):
 pred=s>=t;tp=int(((y==1)&pred).sum());fp=int(((y==0)&pred).sum());fn=int(((y==1)&~pred).sum());tn=int(((y==0)&~pred).sum())
 return {'average_precision':ranked(y,s)[0],'precision':tp/(tp+fp) if tp+fp else None,'recall':tp/(tp+fn) if tp+fn else None,'precision_wilson_95':wilson(tp,tp+fp),'recall_wilson_95':wilson(tp,tp+fn),'tp':tp,'fp':fp,'fn':fn,'tn':tn}
with a.features.open('rb') as stream:features_sha=hashlib.file_digest(stream,'sha256').hexdigest()
identity={'sources':hashes,'features_sha256':features_sha,'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'split_sha256':hashlib.sha256(a.splits.read_bytes()).hexdigest(),'eligible_sha256':hashlib.sha256(a.eligible.read_bytes()).hexdigest() if a.eligible else None,'capture_predictions':bool(a.predictions_prefix),'partition':a.partition,'epochs':a.epochs,'seeds':a.seeds,'batch_size':a.batch_size,'device':str(device),'torch':str(torch.__version__)}
def save(data):
 a.checkpoint.parent.mkdir(parents=True,exist_ok=True);tmp=a.checkpoint.with_name(a.checkpoint.name+'.tmp');torch.save(data,tmp);tmp.replace(a.checkpoint)
results=[];saved=None;first_seed=0
if a.resume:
 saved=torch.load(a.checkpoint,map_location=device,weights_only=True)
 if saved['identity']!=identity:raise ValueError('Checkpoint de otros datos o configuración')
 results=saved['results'];first_seed=saved['seed']
 if a.predictions_prefix:
  for previous in results:
   path=a.predictions_prefix.with_name(a.predictions_prefix.name+f"-seed{previous['seed']}.json")
   if not path.is_file():raise ValueError('Faltan predicciones de una semilla ya terminada')
   prediction=json.loads(path.read_text(encoding='utf8'))
   if prediction['identity']!=identity or prediction['seed']!=previous['seed']:raise ValueError('Predicciones previas incompatibles')
for seed in range(first_seed,a.seeds):
 torch.manual_seed(seed);rng=random.Random(seed);model=nn.Linear(x.shape[1],1).to(device);opt=torch.optim.Adam(model.parameters(),lr=.001);best=-1.;best_epoch=0;state=None;first_epoch=1
 if saved is not None and saved['seed']==seed and saved['model'] is not None:
  model.load_state_dict(saved['model']);opt.load_state_dict(saved['optimizer']);best=saved['best'];best_epoch=saved['best_epoch'];state=saved['best_model'];first_epoch=saved['epoch']+1;rng.setstate(saved['shuffle_rng']);torch.set_rng_state(saved['rng_cpu'].cpu())
  if device.type=='cuda':torch.cuda.set_rng_state_all([v.cpu() for v in saved['rng_cuda']])
 for epoch in range(first_epoch,a.epochs+1):
  ids=parts['train'].copy();rng.shuffle(ids);model.train()
  for i in range(0,len(ids),a.batch_size):
   ix=ids[i:i+a.batch_size];v=torch.from_numpy(np.array(x[ix],copy=True)).to(device);target=torch.tensor(y[ix],dtype=torch.float32,device=device);opt.zero_grad();loss=nn.functional.binary_cross_entropy_with_logits(model(v).flatten(),target);loss.backward();opt.step()
  valid=scores(model,parts['valid']);ap,_=ranked(y[parts['valid']],valid)
  if ap>best:best=ap;best_epoch=epoch;state={k:v.detach().clone() for k,v in model.state_dict().items()}
  save({'identity':identity,'seed':seed,'epoch':epoch,'model':model.state_dict(),'optimizer':opt.state_dict(),'best':best,'best_epoch':best_epoch,'best_model':state,'results':results,'shuffle_rng':rng.getstate(),'rng_cpu':torch.get_rng_state(),'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None})
 model.load_state_dict(state);valid=scores(model,parts['valid']);threshold=ranked(y[parts['valid']],valid)[1];test=scores(model,parts['test']);row={'seed':seed,'best_epoch':best_epoch,'valid_average_precision':best,'threshold_selected_on_valid':threshold,'test':metrics(y[parts['test']],test,threshold)};results.append(row);print(json.dumps(row),flush=True)
 if a.predictions_prefix:
  dest=a.predictions_prefix.with_name(a.predictions_prefix.name+f'-seed{seed}.json');dest.parent.mkdir(parents=True,exist_ok=True);tmp=dest.with_name(dest.name+'.tmp')
  tmp.write_text(json.dumps({'identity':identity,'seed':seed,'threshold':threshold,'rows':[{'index':i,'label':int(y[i]),'score':float(score)} for i,score in zip(parts['test'],test)]}),encoding='utf8');tmp.replace(dest)
 a.output.write_text(json.dumps({'status':'in_progress','results':results},indent=2),encoding='utf-8')
 save({'identity':identity,'seed':seed+1,'epoch':0,'model':None,'optimizer':None,'best':None,'best_epoch':0,'best_model':None,'results':results,'shuffle_rng':None,'rng_cpu':torch.get_rng_state(),'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None});saved=None
report={'model':'frozen CodeBERT CLS + linear head','identity':identity,'representation':meta['identity'],'truncated':meta['truncated'],'truncation_by_split_class':truncation_by_split_class,'partition':a.partition,'sizes':{k:len(v) for k,v in parts.items()},'epochs_max':a.epochs,'seeds':a.seeds,'device':str(device),'results':results}
a.output.write_text(json.dumps(report,indent=2),encoding='utf-8');print(json.dumps(report,indent=2),flush=True)
