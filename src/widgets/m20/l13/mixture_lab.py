"""DoReMi y ley de mezcla con tres fuentes reales y un tokenizador común."""
import os,json,math,hashlib,gc
from pathlib import Path
from contextlib import nullcontext
os.environ.setdefault('CUBLAS_WORKSPACE_CONFIG',':4096:8')
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from scipy.optimize import least_squares
from tokenizers import Tokenizer
from datasets import load_dataset

QUICK=os.getenv('ORYON_QUICK')=='1'
DATA=Path(os.getenv('ORYON_DATA_DIR','./oryon-data'))
OUT=Path(os.getenv('ORYON_MIXTURE_DIR','./oryon-mixture'))
DEVICE=torch.device('cuda' if torch.cuda.is_available() else 'cpu')
CONTEXT=16 if QUICK else 128
PROXY=(32,1,4) if QUICK else (128,4,4)
FINAL=(64,2,4) if QUICK else (320,12,10)
REF_STEPS=60 if QUICK else 4000
PROXY_STEPS=60 if QUICK else 4000
MIX_STEPS=48 if QUICK else 4000
FINAL_STEPS=80 if QUICK else 8000
WIKI_REV='b08601e04326c79dfdd32d625aee71d232d685c3'
SEED=1310
torch.set_num_threads(1);torch.use_deterministic_algorithms(True)

def file_sha(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
    return h.hexdigest()
def text_sha(s): return hashlib.sha256(s.encode('utf-8')).hexdigest()
def model_sha(model):
    h=hashlib.sha256()
    for p in model.state_dict().values():h.update(p.detach().cpu().numpy().tobytes())
    return h.hexdigest()

class RMSNorm(nn.Module):
    def __init__(self,width): super().__init__(); self.weight=nn.Parameter(torch.ones(width))
    def forward(self,x): return F.rms_norm(x,(x.shape[-1],),self.weight,1e-5)
def rotary(x):
    _,_,t,d=x.shape; freq=1./(10000.**(torch.arange(0,d,2,device=x.device,dtype=torch.float32)/d))
    angle=torch.arange(t,device=x.device,dtype=torch.float32)[:,None]*freq[None,:]
    c,s=angle.cos()[None,None,:,:],angle.sin()[None,None,:,:]; a,b=x[...,0::2].float(),x[...,1::2].float()
    return torch.stack((a*c-b*s,a*s+b*c),dim=-1).flatten(-2).to(x.dtype)
class Block(nn.Module):
    def __init__(self,width,heads):
        super().__init__(); self.heads=heads;ff=4*width
        self.norm1,self.norm2=RMSNorm(width),RMSNorm(width)
        self.qkv=nn.Linear(width,3*width,bias=False);self.proj=nn.Linear(width,width,bias=False)
        self.up,self.gate=nn.Linear(width,ff,bias=False),nn.Linear(width,ff,bias=False);self.down=nn.Linear(ff,width,bias=False)
    def forward(self,x):
        b,t,d=x.shape;q,k,v=self.qkv(self.norm1(x)).chunk(3,dim=-1)
        def split(a):return a.reshape(b,t,self.heads,d//self.heads).transpose(1,2)
        q,k,v=rotary(split(q)),rotary(split(k)),split(v)
        a=F.scaled_dot_product_attention(q,k,v,is_causal=True)
        x=x+self.proj(a.transpose(1,2).contiguous().reshape(b,t,d));h=self.norm2(x)
        return x+self.down(F.silu(self.gate(h))*self.up(h))
class MiniLlama(nn.Module):
    def __init__(self,vocab,config):
        super().__init__();width,layers,heads=config
        if width%heads or (width//heads)%2:raise ValueError('Dimensión de cabeza incompatible')
        self.embedding=nn.Embedding(vocab,width);self.blocks=nn.ModuleList(Block(width,heads) for _ in range(layers));self.norm=RMSNorm(width)
        self.apply(self.init)
    @staticmethod
    def init(m):
        if isinstance(m,(nn.Linear,nn.Embedding)):nn.init.normal_(m.weight,0.,.02)
    def forward(self,ids):
        x=self.embedding(ids)
        for block in self.blocks:x=block(x)
        return F.linear(self.norm(x),self.embedding.weight)

class Windows:
    def __init__(self,arrays):
        self.arrays=[];counts=[]
        for arr in arrays:
            available=len(arr)-CONTEXT
            if available>0:self.arrays.append(arr);counts.append(available)
        if not counts:raise ValueError('Dominio sin ventanas suficientes')
        self.cumulative=np.cumsum(counts,dtype=np.int64)
        self.tokens=sum(len(a) for a in self.arrays)
    def batch(self,rng):
        draw=int(rng.integers(0,int(self.cumulative[-1])));i=int(np.searchsorted(self.cumulative,draw,side='right'))
        pos=draw-(int(self.cumulative[i-1]) if i else 0)
        row=torch.as_tensor(np.array(self.arrays[i][pos:pos+CONTEXT+1],dtype=np.int64),device=DEVICE)
        return row[:-1][None,:],row[1:][None,:]

def read_l07(manifest,tokenizer):
    arrays=[];validation=[];val_hashes=set();dtype=np.dtype(manifest['dtype'])
    for domain in ('tiny','fineweb'):
        shards=[]
        for row in manifest['groups'][domain+'/train']['shards']:
            path=DATA/row['path']
            if path.stat().st_size!=row['tokens']*dtype.itemsize or file_sha(path)!=row['sha256']:raise ValueError('Shard incompatible')
            shards.append(np.memmap(path,mode='r',dtype=dtype))
        arrays.append(Windows(shards));spec=manifest['groups'][domain+'/validation'];path=DATA/spec['validation_jsonl']
        if file_sha(path)!=spec['validation_sha256']:raise ValueError('Validación incompatible')
        tokens=[]
        for line in path.read_text(encoding='utf-8').splitlines():
            row=json.loads(line);text=row['text']
            if text_sha(text)!=row['sha256']:raise ValueError('Documento de validación incompatible')
            val_hashes.add(text_sha(text));ids=tokenizer.encode(text,add_special_tokens=False).ids
            if ids and tokenizer.decode(ids,skip_special_tokens=False)==text:tokens.append(ids[:64 if QUICK else 1024])
            if len(tokens)>=(2 if QUICK else 20):break
        if not tokens:raise ValueError('Sin evaluación por dominio')
        validation.append(tokens)
    return arrays,validation,val_hashes

def read_wiki(tokenizer,eot,forbidden):
    dataset=load_dataset('Salesforce/wikitext','wikitext-2-raw-v1',revision=WIKI_REV)
    validation=[];eval_hash=set(forbidden);validation_hash=hashlib.sha256()
    for split in ('validation','test'):
        for row in dataset[split]:
            text=row['text']
            if len(text.strip())<100:continue
            eval_hash.add(text_sha(text))
            if split=='validation' and len(validation)<(2 if QUICK else 20):
                ids=tokenizer.encode(text,add_special_tokens=False).ids
                if ids and tokenizer.decode(ids,skip_special_tokens=False)==text:
                    validation.append(ids[:64 if QUICK else 1024]);validation_hash.update(bytes.fromhex(text_sha(text)))
    limit=500 if QUICK else 20000; tokens=[];docs=duplicates=0;train_hash=hashlib.sha256()
    for row in dataset['train']:
        text=row['text']
        if len(text.strip())<100:continue
        if text_sha(text) in eval_hash:duplicates+=1;continue
        tokens.extend(tokenizer.encode(text,add_special_tokens=False).ids+[eot]);docs+=1;train_hash.update(bytes.fromhex(text_sha(text)))
        if docs>=limit:break
    if not validation or len(tokens)<=CONTEXT:raise ValueError('WikiText sin datos suficientes')
    info={'dataset':'Salesforce/wikitext','config':'wikitext-2-raw-v1','revision':WIKI_REV,
          'train_fingerprint':dataset['train']._fingerprint,'validation_fingerprint':dataset['validation']._fingerprint,
          'train_documents':docs,'excluded_exact_eval_matches':duplicates,
          'train_documents_hash_sequence_sha256':train_hash.hexdigest(),
          'validation_documents_hash_sequence_sha256':validation_hash.hexdigest(),
          'note':'Se excluyen coincidencias exactas con textos de validación disponibles; los shards de entrenamiento de l07 no permiten descartar solapamientos parciales entre dominios'}
    return Windows([np.asarray(tokens,dtype=np.int64)]),validation,info

def per_token(model,x,y):
    logits=model(x).float()
    return F.cross_entropy(logits.reshape(-1,logits.shape[-1]),y.reshape(-1),reduction='none')
def precision():return torch.autocast('cuda',dtype=torch.bfloat16) if DEVICE.type=='cuda' and torch.cuda.is_bf16_supported() else nullcontext()
def weights_update(weights,excess,eta=1.,smooth=.001):
    weights=np.asarray(weights,dtype=np.float64);excess=np.asarray(excess,dtype=np.float64)
    if weights.ndim!=1 or excess.shape!=weights.shape or not np.all(np.isfinite(weights)) or not np.all(np.isfinite(excess)) or np.any(weights<=0):raise ValueError('Pesos o excesos inválidos')
    if not np.isfinite(eta) or eta<0 or not 0<=smooth<=1:raise ValueError('Hiperparámetros inválidos')
    with np.errstate(over='ignore',invalid='ignore'):z=np.log(weights)+eta*excess
    if not np.all(np.isfinite(z)):raise ValueError('Actualización fuera del rango numérico')
    z-=z.max();u=np.exp(z);u/=u.sum()
    return (1-smooth)*u+smooth/len(u)

@torch.inference_mode()
def evaluate(model,validation,eot):
    model.eval();results=[]
    for docs in validation:
        total,count=0.,0
        for ids in docs:
            for start in range(0,len(ids),CONTEXT):
                y=ids[start:start+CONTEXT];x=torch.tensor([[eot]+y[:-1]],device=DEVICE);target=torch.tensor(y,device=DEVICE)
                total+=float(F.cross_entropy(model(x)[0].float(),target,reduction='sum'));count+=len(y)
        results.append({'nll_nats':total,'tokens':count,'loss_nats_per_token':total/count})
    return results

def schedule(step,total):
    warmup=min(2 if QUICK else 200,max(1,total//4));decay=min(2 if QUICK else 1000,max(1,total//5))
    if step<warmup:return 3e-4*(step+1)/warmup
    if step<total-decay:return 3e-4
    return 3e-4*(.1+.9*(1-min(1.,(step-(total-decay)+1)/decay)))

def train_mixture(config,steps,proportions,domains,validation,eot,vocab,seed):
    torch.manual_seed(seed);model=MiniLlama(vocab,config).to(DEVICE);rng=np.random.default_rng(seed);opt=torch.optim.AdamW(model.parameters(),lr=3e-4,weight_decay=.1)
    initial_sha=model_sha(model)
    counts=np.zeros(len(domains),dtype=int)
    for step in range(steps):
        for group in opt.param_groups:group['lr']=schedule(step,steps)
        domain=int(rng.choice(len(domains),p=proportions));counts[domain]+=CONTEXT;x,y=domains[domain].batch(rng)
        opt.zero_grad(set_to_none=True)
        with precision():loss=per_token(model,x,y).mean()
        if not torch.isfinite(loss):raise FloatingPointError('Pérdida no finita')
        loss.backward();nn.utils.clip_grad_norm_(model.parameters(),1.);opt.step()
    measured=evaluate(model,validation,eot)
    info={'seed':seed,'steps':steps,'initial_sha256':initial_sha,'requested_mix':list(map(float,proportions)),
          'actual_tokens':counts.tolist(),'actual_mix':(counts/counts.sum()).tolist(),
          'exposure_over_available_tokens':[float(counts[i]/domains[i].tokens) for i in range(len(domains))],
          'validation':measured,'parameters_total':sum(p.numel() for p in model.parameters()),
          'non_embedding_parameters':sum(p.numel() for p in model.parameters())-model.embedding.weight.numel()}
    return model,info

def learn_doremi(ref,domains,vocab,steps):
    ref.eval();torch.manual_seed(SEED+1);proxy=MiniLlama(vocab,PROXY).to(DEVICE)
    opt=torch.optim.AdamW(proxy.parameters(),lr=3e-4,weight_decay=.1);rng=np.random.default_rng(SEED+2)
    alpha=np.full(len(domains),1./len(domains));history=[]
    for step in range(steps):
        for group in opt.param_groups:group['lr']=schedule(step,steps)
        opt.zero_grad(set_to_none=True);terms=[];excess=[]
        for domain in domains:
            x,y=domain.batch(rng)
            with torch.no_grad(),precision():baseline=per_token(ref,x,y).detach()
            with precision():proxy_loss=per_token(proxy,x,y)
            terms.append(proxy_loss.mean());excess.append(float((proxy_loss.detach()-baseline).clamp_min(0).mean()))
        alpha=weights_update(alpha,excess)
        loss=sum(float(alpha[i])*terms[i] for i in range(len(domains)))
        if not torch.isfinite(loss):raise FloatingPointError('Pérdida proxy no finita')
        loss.backward();nn.utils.clip_grad_norm_(proxy.parameters(),1.);opt.step()
        history.append({'step':step+1,'weights':alpha.tolist(),'positive_token_excess':excess})
    average=np.mean([x['weights'] for x in history],axis=0)
    del proxy,opt;gc.collect()
    if DEVICE.type=='cuda':torch.cuda.empty_cache()
    return average,history

def fit_laws(rows):
    fit=[r for r in rows if r['split']=='fit'];held=[r for r in rows if r['split']=='holdout']
    x=np.array([r['actual_mix'][:2] for r in fit]);test_x=np.array([r['actual_mix'][:2] for r in held]);outputs=[]
    if len({tuple(r) for r in x})<4:raise ValueError('No hay suficientes mezclas distintas para ajustar')
    for domain in range(3):
        y=np.array([r['validation'][domain]['loss_nats_per_token'] for r in fit]);test_y=np.array([r['validation'][domain]['loss_nats_per_token'] for r in held])
        def fun(z):return z[0]+np.exp(z[1]+x@z[2:])-y
        def jac(z):
            v=np.exp(z[1]+x@z[2:])
            return np.column_stack((np.ones(len(x)),v,v*x[:,0],v*x[:,1]))
        y0=max(float(y.min())*.5,1e-3);starts=[[y0,math.log(y0),0.,0.],[y0,math.log(y0),-.2,.2],[y0,math.log(y0),.2,-.2]]
        candidates=[least_squares(fun,s,jac=jac,bounds=([0.,-20.,-20.,-20.],[100.,20.,20.,20.]),max_nfev=5000,x_scale='jac') for s in starts]
        best=min(candidates,key=lambda v:float(np.sum(v.fun**2)));z=best.x
        pred=z[0]+np.exp(z[1]+test_x@z[2:])
        condition=float(np.linalg.cond(jac(z)))
        lower=np.array([0.,-20.,-20.,-20.]);upper=np.array([100.,20.,20.,20.])
        at_bounds=[name for name,val,lo,hi in zip(('c','b','t1','t2'),z,lower,upper) if min(val-lo,hi-val)<1e-4]
        outputs.append({'c':float(z[0]),'b':float(z[1]),'t':[float(z[2]),float(z[3])],
            'train_rmse':float(np.sqrt(np.mean(best.fun**2))),'holdout_rmse':float(np.sqrt(np.mean((pred-test_y)**2))),
            'holdout_predictions':pred.tolist(),'optimizer_success':bool(best.success),'parameters_near_bounds':at_bounds,
            'jacobian_condition':condition if np.isfinite(condition) else None,
            'note':'r3=1-r1-r2; el intercepto absorbe el coeficiente redundante del símplex'})
    return outputs

def save_progress(path,state):
    temporary=path.with_suffix('.tmp')
    temporary.write_text(json.dumps(state,ensure_ascii=False,indent=2),encoding='utf-8')
    temporary.replace(path)

def main():
    OUT.mkdir(parents=True,exist_ok=True);path=DATA/'manifest.json';manifest=json.loads(path.read_text(encoding='utf-8'))
    tok_path=DATA/manifest['tokenizer']['path']
    if manifest['version']!=1 or manifest['dtype'] not in ('<u2','<u4') or file_sha(tok_path)!=manifest['tokenizer']['sha256']:raise ValueError('Manifiesto o tokenizador incompatibles')
    tok=Tokenizer.from_file(str(tok_path));eot=int(manifest['tokenizer']['eot_id']);vocab=eot+1
    if tok.get_vocab_size()!=eot or manifest['tokenizer']['model_vocab_size']!=vocab:raise ValueError('EOT incompatible')
    domains,validation,forbidden=read_l07(manifest,tok);wiki,wiki_validation,wiki_info=read_wiki(tok,eot,forbidden)
    domains.append(wiki);validation.append(wiki_validation);names=['TinyStories','FineWeb-Edu','WikiText-2']
    uniform=np.full(3,1/3)
    identity={'resume_version':1,'manifest_sha256':file_sha(path),'tokenizer_sha256':file_sha(tok_path),
        'wiki':wiki_info,'quick':QUICK,'context':CONTEXT,'proxy':PROXY,'final':FINAL,
        'steps':[REF_STEPS,PROXY_STEPS,MIX_STEPS,FINAL_STEPS],'seed':SEED,
        'torch':str(torch.__version__),'numpy':np.__version__,'device':str(DEVICE),
        'gpu':torch.cuda.get_device_name(DEVICE) if DEVICE.type=='cuda' else None,
        'autocast_bf16':bool(DEVICE.type=='cuda' and torch.cuda.is_bf16_supported())}
    # La identidad serializada usa listas tanto en el primer arranque como al reanudar.
    identity=json.loads(json.dumps(identity))
    progress_path=OUT/'mixture-progress.json'
    if progress_path.exists():
        progress=json.loads(progress_path.read_text(encoding='utf-8'))
        if progress.get('identity')!=identity:raise ValueError('La configuración o los datos cambiaron: usa otro directorio de salida')
        print('Reanudación:',len(progress['mixtures']),'mezclas y',len(progress['final_models']),'modelos finales ya medidos',flush=True)
    else:
        progress={'identity':identity,'reference':None,'doremi':None,'mixtures':[],'final_models':[]}
    if progress['doremi'] is None:
        ref,ref_info=train_mixture(PROXY,REF_STEPS,uniform,domains,validation,eot,vocab,SEED)
        learned,trace=learn_doremi(ref,domains,vocab,PROXY_STEPS)
        progress['reference']=ref_info;progress['doremi']={'weights_mean':learned.tolist(),'trace':trace}
        save_progress(progress_path,progress)
        del ref;gc.collect()
        if DEVICE.type=='cuda':torch.cuda.empty_cache()
    ref_info=progress['reference'];learned=np.asarray(progress['doremi']['weights_mean']);trace=progress['doremi']['trace']
    rng=np.random.default_rng(SEED+3);mixes=[uniform,*np.eye(3)]
    mixes.extend(rng.dirichlet(np.ones(3),size=16));rows=progress['mixtures']
    if [row['index'] for row in rows]!=list(range(len(rows))) or len(rows)>len(mixes):raise ValueError('Progreso de mezclas incompatible')
    for i,row in enumerate(rows):
        if not np.array_equal(np.asarray(row['requested_mix']),np.asarray(mixes[i])) or row['split']!=('holdout' if i in (3,7,11,15,19) else 'fit'):
            raise ValueError('Orden o proporciones de mezclas incompatibles')
    for i,mix in enumerate(mixes):
        if i<len(rows):continue
        model,row=train_mixture(PROXY,MIX_STEPS,np.asarray(mix),domains,validation,eot,vocab,SEED+4)
        row['index']=i;row['split']='holdout' if i in (3,7,11,15,19) else 'fit';rows.append(row)
        save_progress(progress_path,progress)
        print('Mezcla',i,'pérdidas',[round(v['loss_nats_per_token'],4) for v in row['validation']],flush=True)
        del model;gc.collect()
        if DEVICE.type=='cuda':torch.cuda.empty_cache()
    laws=fit_laws(rows);final=progress['final_models']
    if [row['name'] for row in final]!=['uniforme','doremi'][:len(final)]:raise ValueError('Progreso de modelos finales incompatible')
    for label,mix in [('uniforme',uniform),('doremi',learned)]:
        if any(row['name']==label for row in final):continue
        model,row=train_mixture(FINAL,FINAL_STEPS,mix,domains,validation,eot,vocab,SEED+5)
        row['name']=label;final.append(row);save_progress(progress_path,progress);del model;gc.collect()
        if DEVICE.type=='cuda':torch.cuda.empty_cache()
    if final[0]['initial_sha256']!=final[1]['initial_sha256']:raise AssertionError('Inicializaciones de comparación distintas')
    result={'domains':names,'config':{'quick':QUICK,'seed':SEED,'context':CONTEXT,'reference_steps':REF_STEPS,
        'proxy_steps':PROXY_STEPS,'mixture_steps':MIX_STEPS,'final_steps':FINAL_STEPS,'batch_sequences':1,
        'D_definition':'tokens objetivo presentados; muestreo por ventanas con reemplazo',
        'doremi':'recorte por token antes de la media, gradiente exponenciado, suavizado 0.001 y promedio temporal',
        'law':'L_i(r)=c_i+exp(b_i+t_i1*r1+t_i2*r2), r3=1-r1-r2',
        'law_fit':'Mínimos cuadrados, jacobiano analítico, escalado jac y hasta 5000 evaluaciones por inicio; convergencia no prueba identificabilidad.'},
        'source':{'manifest_sha256':file_sha(path),'tokenizer_sha256':file_sha(tok_path),'wiki':wiki_info,
            'l07_validation_sha256':[manifest['groups'][x+'/validation']['validation_sha256'] for x in ('tiny','fineweb')],
            'torch':torch.__version__,'device':str(DEVICE)},
        'domain_source_tokens':[d.tokens for d in domains],'reference':ref_info,'doremi':{'weights_mean':learned.tolist(),'trace':trace},
        'mixtures':rows,'laws':laws,'final_models':final,
        'limitations':'Muestreo con reemplazo, muestras pequeñas y posibles coincidencias aproximadas entre fuentes; no se demuestra transferencia ni mejora general.'}
    (OUT/'mixture-report.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Pesos medios DoReMi:',learned.tolist(),flush=True)
    print('RMSE mezclas reservadas:',[v['holdout_rmse'] for v in laws],flush=True)
    print('Informe:',OUT/'mixture-report.json',flush=True)

if __name__=='__main__':main()
