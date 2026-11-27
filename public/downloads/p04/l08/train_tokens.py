"""Bolsa de tokens de PrimeVul, selección de umbral solo en validación.
Lee las asignaciones de audit.py en el orden train/valid/test de origen.
"""
import argparse, hashlib, json, random, re
from pathlib import Path
import numpy as np
import torch
from torch import nn
TOKEN_RE=re.compile(r'[A-Za-z_][A-Za-z_0-9]*|\d+|[^\s]', re.UNICODE)
def tokens(code): return TOKEN_RE.findall(code)

p=argparse.ArgumentParser(); p.add_argument('--root',type=Path,required=True); p.add_argument('--splits',type=Path,required=True)
p.add_argument('--partition',choices=['random','grouped_near','official_temporal','project','commit'],required=True)
p.add_argument('--eligible',type=Path,help='JSON con índices para comparar sobre la misma cobertura CPG')
p.add_argument('--epochs',type=int,default=30); p.add_argument('--seeds',type=int,default=4); p.add_argument('--batch-size',type=int,default=128)
p.add_argument('--output',type=Path,default=Path('token-results.json'));p.add_argument('--checkpoint',type=Path,default=Path('token-checkpoint.pt'));p.add_argument('--resume',action='store_true');p.add_argument('--predictions-prefix',type=Path); a=p.parse_args()
if min(a.epochs,a.seeds,a.batch_size)<1:p.error('Presupuestos deben ser positivos')
torch.set_num_threads(4); device=torch.device('cuda' if torch.cuda.is_available() else 'cpu'); bins=65536
rows=[]; source_hashes={}
for part in ('train','valid','test'):
    path=a.root/f'primevul_{part}.jsonl'
    with path.open('rb') as f: source_hashes[path.name]=hashlib.file_digest(f,'sha256').hexdigest()
    with path.open(encoding='utf-8') as f:
        rows.extend(json.loads(line) for line in f)
assignment=json.loads(a.splits.read_text(encoding='utf-8'))
if assignment['source_sha256']!=source_hashes:raise ValueError('Las particiones corresponden a otros archivos')
split=assignment['splits'][a.partition]
if len(split)!=len(rows):raise ValueError('La asignación no coincide con el corpus')
allowed=set(json.loads(a.eligible.read_text(encoding='utf-8'))) if a.eligible else set(range(len(rows)))
def hashed(row):
    ids={int.from_bytes(hashlib.blake2b(t.encode('utf-8'),digest_size=8).digest(),'little')%bins for t in tokens(row['func'])}
    return sorted(ids) or [0]
x=[hashed(r) for r in rows]; labels=np.array([int(r['target']) for r in rows]); parts={k:[i for i in range(len(rows)) if i in allowed and split[i]==k] for k in ('train','valid','test')}
if any(not ids for ids in parts.values()):raise ValueError('Una partición está vacía')
if any(len(set(labels[ids]))<2 for ids in parts.values()):raise ValueError('Cada partición requiere ambas clases para métricas comparables')

def batch(ids):
    offsets=[0]; flat=[]
    for i in ids: flat.extend(x[i]); offsets.append(len(flat))
    return torch.tensor(flat,device=device),torch.tensor(offsets[:-1],device=device),torch.tensor(labels[ids],device=device,dtype=torch.float32)
class Bag(nn.Module):
    def __init__(self):
        super().__init__(); self.weight=nn.EmbeddingBag(bins,1,mode='sum'); self.bias=nn.Parameter(torch.zeros(1)); nn.init.zeros_(self.weight.weight)
    def forward(self,v,o): return self.weight(v,o).flatten()+self.bias

def predictions(model,ids):
    out=[]; model.eval()
    with torch.no_grad():
        for i in range(0,len(ids),a.batch_size):
            values,offsets,_=batch(ids[i:i+a.batch_size]); out.extend(model(values,offsets).sigmoid().cpu().tolist())
    return np.asarray(out)
def average_precision(y,s):
    order=np.argsort(-s,kind='stable'); sy=y[order]; ss=s[order]; pos=int(y.sum()); tp=0; previous=0; ap=0.; i=0
    while i<len(y):
        j=i+1
        while j<len(y) and ss[j]==ss[i]:j+=1
        tp+=int(sy[i:j].sum()); ap+=(tp-previous)/pos*(tp/j); previous=tp; i=j
    return float(ap)
def threshold_f1(y,s):
    order=np.argsort(-s,kind='stable'); y=y[order]; s=s[order]; tp=0; pos=int(y.sum()); best=(-1.,float('inf')); i=0
    while i<len(y):
        j=i+1
        while j<len(y) and s[j]==s[i]:j+=1
        tp+=int(y[i:j].sum()); f1=2*tp/(j+pos)
        if f1>best[0]: best=(f1,float(s[i]))
        i=j
    return best[1]
def wilson(success,n):
    if n==0:return None
    z=1.959963984540054;p=success/n;den=1+z*z/n;center=(p+z*z/(2*n))/den;half=z*np.sqrt(p*(1-p)/n+z*z/(4*n*n))/den
    return [float(max(0,center-half)),float(min(1,center+half))]
def metrics(y,s,t):
    pred=s>=t; tp=int(((y==1)&pred).sum()); fp=int(((y==0)&pred).sum()); fn=int(((y==1)&~pred).sum()); tn=int(((y==0)&~pred).sum())
    return {'average_precision':average_precision(y,s),'precision':tp/(tp+fp) if tp+fp else None,'recall':tp/(tp+fn) if tp+fn else None,'precision_wilson_95':wilson(tp,tp+fp),'recall_wilson_95':wilson(tp,tp+fn),'tp':tp,'fp':fp,'fn':fn,'tn':tn}
identity={'sources':source_hashes,'script_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'split_sha256':hashlib.sha256(a.splits.read_bytes()).hexdigest(),'eligible_sha256':hashlib.sha256(a.eligible.read_bytes()).hexdigest() if a.eligible else None,'capture_predictions':bool(a.predictions_prefix),'partition':a.partition,'epochs':a.epochs,'seeds':a.seeds,'batch_size':a.batch_size,'device':str(device),'torch':str(torch.__version__)}
def save(data):
    a.checkpoint.parent.mkdir(parents=True,exist_ok=True);temp=a.checkpoint.with_name(a.checkpoint.name+'.tmp');torch.save(data,temp);temp.replace(a.checkpoint)
results=[]; saved=None; first_seed=0
if a.resume:
    saved=torch.load(a.checkpoint,map_location=device,weights_only=True)
    if saved['identity']!=identity:raise ValueError('Checkpoint de otro corpus o configuración')
    results=saved['results'];first_seed=saved['seed']
    if a.predictions_prefix:
        for previous in results:
            path=a.predictions_prefix.with_name(a.predictions_prefix.name+f"-seed{previous['seed']}.json")
            if not path.is_file():raise ValueError('Faltan predicciones de una semilla ya terminada')
            prediction=json.loads(path.read_text(encoding='utf8'))
            if prediction['identity']!=identity or prediction['seed']!=previous['seed']:raise ValueError('Predicciones previas incompatibles')
for seed in range(first_seed,a.seeds):
    torch.manual_seed(seed); rng=random.Random(seed); model=Bag().to(device); opt=torch.optim.Adam(model.parameters(),lr=.001,weight_decay=1e-5); best=-1.; best_epoch=0;state=None;first_epoch=1
    if saved is not None and saved['seed']==seed and saved['model'] is not None:
        model.load_state_dict(saved['model']);opt.load_state_dict(saved['optimizer']);best=saved['best'];best_epoch=saved['best_epoch'];state=saved['best_model'];first_epoch=saved['epoch']+1;rng.setstate(saved['shuffle_rng']);torch.set_rng_state(saved['rng_cpu'].cpu())
        if device.type=='cuda':torch.cuda.set_rng_state_all([v.cpu() for v in saved['rng_cuda']])
    for epoch in range(first_epoch,a.epochs+1):
        ids=parts['train'].copy(); rng.shuffle(ids); model.train()
        for i in range(0,len(ids),a.batch_size):
            values,offsets,y=batch(ids[i:i+a.batch_size]); opt.zero_grad(); loss=nn.functional.binary_cross_entropy_with_logits(model(values,offsets),y); loss.backward(); opt.step()
        valid=predictions(model,parts['valid']); ap=average_precision(labels[parts['valid']],valid)
        if ap>best: best=ap; best_epoch=epoch; state={k:v.detach().clone() for k,v in model.state_dict().items()}
        save({'identity':identity,'seed':seed,'epoch':epoch,'model':model.state_dict(),'optimizer':opt.state_dict(),'best':best,'best_epoch':best_epoch,'best_model':state,'results':results,'shuffle_rng':rng.getstate(),'rng_cpu':torch.get_rng_state(),'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None})
    model.load_state_dict(state); valid=predictions(model,parts['valid']); threshold=threshold_f1(labels[parts['valid']],valid); test=predictions(model,parts['test'])
    result={'seed':seed,'best_epoch':best_epoch,'valid_average_precision':best,'threshold_selected_on_valid':threshold,'test':metrics(labels[parts['test']],test,threshold)}
    results.append(result); print(json.dumps(result),flush=True); a.output.write_text(json.dumps({'status':'in_progress','results':results},indent=2),encoding='utf-8')
    if a.predictions_prefix:
        dest=a.predictions_prefix.with_name(a.predictions_prefix.name+f'-seed{seed}.json');dest.parent.mkdir(parents=True,exist_ok=True);tmp=dest.with_name(dest.name+'.tmp')
        tmp.write_text(json.dumps({'identity':identity,'seed':seed,'threshold':threshold,'rows':[{'index':i,'label':int(labels[i]),'score':float(score)} for i,score in zip(parts['test'],test)]}),encoding='utf8');tmp.replace(dest)
    save({'identity':identity,'seed':seed+1,'epoch':0,'model':None,'optimizer':None,'best':None,'best_epoch':0,'best_model':None,'results':results,'shuffle_rng':None,'rng_cpu':torch.get_rng_state(),'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None});saved=None
report={'model':'hashed token-set logistic regression','identity':identity,'hash_bins':bins,'partition':a.partition,'sizes':{k:len(v) for k,v in parts.items()},'epochs_max':a.epochs,'seeds':a.seeds,'device':str(device),'results':results}
a.output.write_text(json.dumps(report,indent=2),encoding='utf-8'); print(json.dumps(report,indent=2),flush=True)
