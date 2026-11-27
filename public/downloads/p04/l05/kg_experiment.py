"""Tripletas FB15k-237: puntuación propia, muestreo y ranking completo."""
import argparse
import hashlib
import json
import math
import time
import urllib.request
from collections import defaultdict, Counter
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

parser=argparse.ArgumentParser()
parser.add_argument('--root',default=str(Path.home()/'.cache'/'oryon'/'datasets'/'FB15k-237'))
parser.add_argument('--model',choices=['rotate','transe','distmult'],default='rotate')
parser.add_argument('--sampler',choices=['adversarial','uniform'],default='adversarial')
parser.add_argument('--dimension',type=int,default=1000)
parser.add_argument('--batch-size',type=int,default=1024)
parser.add_argument('--microbatch',type=int,default=0,help='Positivas por microlote; 0 usa todo el lote, una sola actualización Adam')
parser.add_argument('--negatives',type=int,default=256)
parser.add_argument('--chunk',type=int,default=16)
parser.add_argument('--steps',type=int,default=100000)
parser.add_argument('--learning-rate',type=float,default=.00005)
parser.add_argument('--margin',type=float,default=9.)
parser.add_argument('--alpha',type=float,default=1.)
parser.add_argument('--seed',type=int,default=0)
parser.add_argument('--checkpoint',default='kg-checkpoint.pt')
parser.add_argument('--checkpoint-every',type=int,default=100)
parser.add_argument('--output',default='kg-results.json')
parser.add_argument('--resume',action='store_true')
parser.add_argument('--evaluate-checkpoint',action='store_true',help='Evalúa el checkpoint sin entrenar; requiere --resume')
parser.add_argument('--validation-only',action='store_true',help='No consulta métricas de test')
parser.add_argument('--test-only',action='store_true',help='Calcula solo test, tras fijar el protocolo')
parser.add_argument('--pause-after',type=int,default=0,help='Pausa después de este paso guardando checkpoint; 0 ejecuta todo')
parser.add_argument('--profile',default='',help='Archivo JSON para tiempos y memoria CUDA del segmento')
parser.add_argument('--eval-limit',type=int,default=0,help='0 evalúa todo; valor positivo es solo diagnóstico')
parser.add_argument('--eval-batch',type=int,default=8,help='Consultas de ranking por lote; no cambia candidatos ni filtrado')
args=parser.parse_args()
if min(args.dimension,args.batch_size,args.negatives,args.chunk,args.steps,args.checkpoint_every,args.eval_batch)<1: parser.error('Presupuestos deben ser positivos')
if args.pause_after<0 or args.pause_after>args.steps: parser.error('pause-after fuera de rango')
if args.microbatch<0: parser.error('microbatch no puede ser negativo')
if args.evaluate_checkpoint and not args.resume: parser.error('--evaluate-checkpoint requiere --resume')
if args.validation_only and args.test_only: parser.error('Elige un solo conjunto de evaluación')
if args.evaluate_checkpoint and args.pause_after: parser.error('No combines evaluación con pausa de entrenamiento')
torch.set_num_threads(4); torch.manual_seed(args.seed); torch.cuda.manual_seed_all(args.seed)
device=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
root=Path(args.root); root.mkdir(parents=True,exist_ok=True)
commit='2e440e0f9c687314d5ff67ead68ce985dc446e3a'
for name in ('entities.dict','relations.dict','train.txt','valid.txt','test.txt'):
    path=root/name
    if not path.exists():
        url=f'https://raw.githubusercontent.com/DeepGraphLearning/KnowledgeGraphEmbedding/{commit}/data/FB15k-237/{name}'
        with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'OryonLearn'}),timeout=180) as response:
            path.write_bytes(response.read())
def dictionary(name):
    return {line.split('\t')[1]:int(line.split('\t')[0]) for line in (root/name).read_text(encoding='utf-8').splitlines()}
entities=dictionary('entities.dict'); relations=dictionary('relations.dict'); ne=len(entities); nr=len(relations)
def triples(name):
    rows=[line.split('\t') for line in (root/name).read_text(encoding='utf-8').splitlines()]
    return np.asarray([(entities[h],relations[r],entities[t]) for h,r,t in rows],dtype=np.int64)
train,valid,test=(triples(f'{part}.txt') for part in ('train','valid','test'))
identity=hashlib.sha256()
for name in ('entities.dict','relations.dict','train.txt','valid.txt','test.txt'):
    identity.update(name.encode())
    with (root/name).open('rb') as stream: identity.update(hashlib.file_digest(stream,'sha256').digest())
identity=identity.hexdigest()
with Path(__file__).open('rb') as stream: program_identity=hashlib.file_digest(stream,'sha256').hexdigest()
print('entidades',ne,'relaciones',nr,'train/valid/test',len(train),len(valid),len(test),flush=True)
def encode(h,r,t): return (h*nr+r)*ne+t
known_train=torch.tensor(sorted({encode(int(h),int(r),int(t)) for h,r,t in train}),device=device)
data=torch.as_tensor(train,device=device)
freq=Counter()
for h,r,t in train:
    freq[(int(h),int(r))]+=1; freq[(int(t),-int(r)-1)]+=1
weights=torch.tensor([math.sqrt(1/(freq[(int(h),int(r))]+freq[(int(t),-int(r)-1)]+8)) for h,r,t in train],device=device)

class KGE(nn.Module):
    def __init__(self):
        super().__init__(); d=args.dimension; self.scale=(args.margin+2.)/d
        self.entity=nn.Embedding(ne,2*d if args.model=='rotate' else d)
        self.relation=nn.Embedding(nr,d)
        nn.init.uniform_(self.entity.weight,-self.scale,self.scale)
        nn.init.uniform_(self.relation.weight,-self.scale,self.scale)
    def forward(self,h,r,t):
        a=self.entity(h); b=self.entity(t); rel=self.relation(r)
        if args.model=='transe': return args.margin-(a+rel-b).abs().sum(-1)
        if args.model=='distmult': return (a*rel*b).sum(-1)
        ar,ai=a.chunk(2,-1); br,bi=b.chunk(2,-1); phase=rel/(self.scale/math.pi)
        real=ar*phase.cos()-ai*phase.sin()-br
        imag=ar*phase.sin()+ai*phase.cos()-bi
        return args.margin-torch.sqrt(real.square()+imag.square()+1e-15).sum(-1)

def sample_negative(pos,head):
    neg=torch.randint(ne,(len(pos),args.negatives),device=device)
    while True:
        h=neg if head else pos[:,0,None]
        t=pos[:,2,None] if head else neg
        keys=encode(h,pos[:,1,None],t)
        loc=torch.searchsorted(known_train,keys).clamp_max(len(known_train)-1)
        bad=known_train[loc]==keys
        if not bool(bad.any()): return neg
        neg[bad]=torch.randint(ne,(int(bad.sum()),),device=device)

def neg_score(model,pos,negative,head):
    return model(negative if head else pos[:,0,None],pos[:,1,None],pos[:,2,None] if head else negative)

def train_step(model,opt,pos,w,neg,head):
    # w está normalizado una vez sobre todo el lote efectivo. Los negativos
    # se presortean antes de dividir las filas para conservar el mismo RNG.
    opt.zero_grad(); positive_loss=torch.zeros((),device=pos.device); negative_loss=torch.zeros((),device=pos.device)
    micro=args.microbatch or len(pos)
    for begin in range(0,len(pos),micro):
        p=pos[begin:begin+micro]; weights=w[begin:begin+micro]; negatives=neg[begin:begin+micro]
        with torch.no_grad():
            scores=torch.cat([neg_score(model,p,negatives[:,i:i+args.chunk],head) for i in range(0,args.negatives,args.chunk)],dim=1)
            probs=F.softmax(args.alpha*scores,dim=1) if args.sampler=='adversarial' else torch.full_like(scores,1/args.negatives)
        positive=model(p[:,0],p[:,1],p[:,2]); part=-(weights*F.logsigmoid(positive)).sum()/2
        part.backward(); positive_loss+=part.detach()
        for i in range(0,args.negatives,args.chunk):
            chunk_score=neg_score(model,p,negatives[:,i:i+args.chunk],head)
            part=-(weights[:,None]*probs[:,i:i+args.chunk]*F.logsigmoid(-chunk_score)).sum()/2
            part.backward(); negative_loss+=part.detach()
    opt.step()
    return positive_loss,negative_loss

model=KGE().to(device); opt=torch.optim.Adam(model.parameters(),lr=args.learning_rate); start_step=0
if args.resume:
    saved=torch.load(args.checkpoint,map_location=device,weights_only=True)
    if saved['identity']!=identity or saved.get('program')!=program_identity or saved['torch']!=str(torch.__version__) or saved['device']!=str(device):
        raise ValueError('El checkpoint no coincide con datos, dispositivo o versión de PyTorch')
    for key in ('model','sampler','dimension','batch_size','microbatch','negatives','chunk','steps','learning_rate','margin','alpha','seed'):
        if saved['args'][key]!=getattr(args,key): raise ValueError(f'La configuración de {key} no coincide con el checkpoint')
    model.load_state_dict(saved['model']); opt.load_state_dict(saved['optimizer']); start_step=int(saved['step'])
    torch.set_rng_state(saved['rng_cpu'].cpu())
    if device.type=='cuda' and saved['rng_cuda'] is not None: torch.cuda.set_rng_state_all([s.cpu() for s in saved['rng_cuda']])
if args.pause_after and args.pause_after<=start_step: raise ValueError('pause-after no supera el paso guardado')
end_step=start_step if args.evaluate_checkpoint else (args.pause_after or args.steps)
if device.type=='cuda':
    torch.cuda.synchronize(); torch.cuda.reset_peak_memory_stats()
segment_start=time.perf_counter()
for step in range(start_step+1,end_step+1):
    if step==args.steps//2 and step>1:
        opt=torch.optim.Adam(model.parameters(),lr=args.learning_rate/10)
    chosen=torch.randint(len(train),(args.batch_size,),device=device)
    pos=data[chosen]; w=weights[chosen]; w=w/w.sum(); head=bool(step%2)
    neg=sample_negative(pos,head)
    positive_loss,negative_loss=train_step(model,opt,pos,w,neg,head)
    if step%args.checkpoint_every==0 or step==end_step:
        loss_value=float(positive_loss.detach()+negative_loss)
        if not math.isfinite(loss_value): raise FloatingPointError('pérdida no finita; no se guarda checkpoint')
        print('step',step,'loss',round(loss_value,5),flush=True)
        checkpoint=Path(args.checkpoint); checkpoint.parent.mkdir(parents=True,exist_ok=True)
        tmp=checkpoint.with_name(checkpoint.name+'.tmp')
        torch.save({'step':step,'args':vars(args),'identity':identity,'program':program_identity,'torch':str(torch.__version__),'device':str(device),
                    'model':model.state_dict(),'optimizer':opt.state_dict(),'rng_cpu':torch.get_rng_state(),
                    'rng_cuda':torch.cuda.get_rng_state_all() if device.type=='cuda' else None},tmp)
        tmp.replace(checkpoint)
if device.type=='cuda': torch.cuda.synchronize()
elapsed=time.perf_counter()-segment_start
if args.profile:
    profile={'start_step':start_step,'end_step':end_step,'seconds':elapsed,'steps_per_second':(end_step-start_step)/elapsed,
             'device':str(device),'dataset_identity':identity,'program_sha256':program_identity,'device_name':torch.cuda.get_device_name() if device.type=='cuda' else 'CPU',
             'max_allocated_bytes':torch.cuda.max_memory_allocated() if device.type=='cuda' else None,
             'max_reserved_bytes':torch.cuda.max_memory_reserved() if device.type=='cuda' else None,'config':vars(args)}
    Path(args.profile).write_text(json.dumps(profile,indent=2),encoding='utf-8')
    print('segment profile',json.dumps(profile),flush=True)
if end_step<args.steps and not args.evaluate_checkpoint:
    print('Pausa guardada; reanuda con --resume y la configuración original.',flush=True)
    raise SystemExit(0)

known_heads=defaultdict(set); known_tails=defaultdict(set)
def add_known(rows):
    for h,r,t in rows:
        known_heads[(int(r),int(t))].add(int(h)); known_tails[(int(h),int(r))].add(int(t))
add_known(train); add_known(valid)

def evaluate(rows):
    if hasattr(model,'parameters') and not all(bool(torch.isfinite(p).all()) for p in model.parameters()):
        raise FloatingPointError('parámetros no finitos; ranking inválido')
    totals={'raw':[],'filtered':[]}; model.eval()
    with torch.no_grad():
        for offset in range(0,len(rows),args.eval_batch):
            batch=rows[offset:offset+args.eval_batch]
            hh=torch.as_tensor(batch[:,0],device=device).view(-1,1)
            rr=torch.as_tensor(batch[:,1],device=device).view(-1,1)
            tt=torch.as_tensor(batch[:,2],device=device).view(-1,1)
            target=model(hh,rr,tt)
            for head in (True,False):
                answers=hh if head else tt
                known=[known_heads[(int(r),int(t))] if head else known_tails[(int(h),int(r))] for h,r,t in batch]
                counts={key:torch.zeros((len(batch),2),dtype=torch.long,device=device) for key in totals}
                for start in range(0,ne,512):
                    ids=torch.arange(start,min(start+512,ne),device=device).view(1,-1)
                    scores=model(ids if head else hh,rr,tt if head else ids).flatten()
                    scores=scores.view(len(batch),-1)
                    not_target=ids!=answers
                    greater=(scores>target)&not_target; equal=(scores==target)&not_target
                    counts['raw'][:,0]+=greater.sum(dim=1); counts['raw'][:,1]+=equal.sum(dim=1)
                    exclusions=[(i,x-start) for i,group in enumerate(known) for x in group if start<=x<start+ids.shape[1]]
                    if exclusions:
                        ix=torch.tensor(exclusions,device=device,dtype=torch.long)
                        greater[ix[:,0],ix[:,1]]=False; equal[ix[:,0],ix[:,1]]=False
                    counts['filtered'][:,0]+=greater.sum(dim=1); counts['filtered'][:,1]+=equal.sum(dim=1)
                for key,value in counts.items():
                    values=value.cpu().numpy(); totals[key].extend((1+values[:,0]+values[:,1]/2).tolist())
    return {key:{'mrr':float(np.mean(1/np.asarray(ranks))), 'hits1':float(np.mean(np.asarray(ranks)<=1)), 'hits3':float(np.mean(np.asarray(ranks)<=3)), 'hits10':float(np.mean(np.asarray(ranks)<=10)), 'queries':len(ranks)} for key,ranks in totals.items()}

valid_eval=valid if args.eval_limit==0 else valid[:args.eval_limit]
test_eval=test if args.eval_limit==0 else test[:args.eval_limit]
result={'args':vars(args),'device':str(device),'dataset_identity':identity,'program_sha256':program_identity,'trained_steps':end_step,'train_size':len(train),'valid_size':len(valid),'test_size':len(test)}
if not args.test_only:
    result['valid']=evaluate(valid_eval)
if not args.validation_only:
    add_known(test)
    result['test']=evaluate(test_eval)
Path(args.output).write_text(json.dumps(result,indent=2),encoding='utf-8')
print(json.dumps(result,indent=2),flush=True)
