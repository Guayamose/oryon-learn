"""Preentrenamiento continuo con recalentamiento y replay de texto real."""
import gc
import hashlib
import json
import math
import os
import random
from pathlib import Path

import numpy as np
import torch
import datasets
import transformers
from datasets import DownloadConfig, load_dataset
from huggingface_hub import snapshot_download
from torch.nn import functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer

QUICK=os.getenv('ORYON_QUICK')=='1'; OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
OUT=Path(os.getenv('ORYON_CONTINUAL_DIR','./oryon-continual'))
MODEL='HuggingFaceTB/SmolLM2-135M'; REV='93efa2f097d58c2a74874c7e644dbc9b0cee75a2'
OLD='Salesforce/wikitext'; OLD_REV='b08601e04326c79dfdd32d625aee71d232d685c3'
NEW='fancyzhx/ag_news'; NEW_REV='eb185aade064a813bc0b7f42de02595523103ca4'
LIMITS={'train':16 if QUICK else 4096,'validation':4 if QUICK else 64,'test':4 if QUICK else 64}
MAX_TOKENS=512; STEPS=4 if QUICK else 384; DATA_SEED=25250
SEEDS=[2501] if QUICK else [2501,2502,2503]
PEAKS=[1e-5,5e-5] if QUICK else [1e-5,3e-5,5e-5]
REPLAYS=[0.,.25] if QUICK else [0.,.1,.25]
torch.set_num_threads(1)

def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()
def file_hash(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1048576),b''): h.update(chunk)
    return h.hexdigest()
def write_json(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')

def prepare_data(tok):
    if tok.bos_token_id is None: raise ValueError('El tokenizador debe tener BOS')
    config=DownloadConfig(local_files_only=OFFLINE)
    wiki=load_dataset(OLD,'wikitext-2-raw-v1',revision=OLD_REV,download_config=config)
    news=load_dataset(NEW,revision=NEW_REV,download_config=config)
    pools={'old':{'train':[],'validation':[],'test':[]},'new':{'train':[],'validation':[],'test':[]}}
    for split in ('train','validation','test'):
        for row in wiki[split]:
            text=row.get('text')
            if isinstance(text,str) and text.strip(): pools['old'][split].append(text)
    for raw_split in ('train','test'):
        for row in news[raw_split]:
            if row.get('label')!=3: continue
            text=row.get('text')
            if not isinstance(text,str) or not text.strip(): continue
            split='test' if raw_split=='test' else ('validation' if int(sha(text)[:8],16)%10==0 else 'train')
            pools['new'][split].append(text)
    data={domain:{split:[] for split in LIMITS} for domain in ('old','new')}; seen=set()
    # Prioridad a test, luego validación. Un hash idéntico no cruza dominios o splits.
    for split in ('test','validation','train'):
        for domain in ('old','new'):
            candidates=[]
            for text in pools[domain][split]:
                ident=sha(text)
                if ident in seen: continue
                seen.add(ident); candidates.append(text)
            random.Random(DATA_SEED).shuffle(candidates)
            for text in candidates:
                ident=sha(text)
                ids=tok.encode(text,add_special_tokens=False)
                if not ids or len(ids)>MAX_TOKENS: continue
                if tok.decode(ids,skip_special_tokens=False,clean_up_tokenization_spaces=False)!=text: continue
                data[domain][split].append({'id':ident,'text':text,'ids':ids,'bytes':len(text.encode('utf-8'))})
                if len(data[domain][split])==LIMITS[split]: break
            if len(data[domain][split])!=LIMITS[split]: raise ValueError('No hay suficientes documentos válidos en '+domain+' '+split)
    all_ids=[r['id'] for domain in data.values() for rows in domain.values() for r in rows]
    if len(all_ids)!=len(set(all_ids)): raise ValueError('Particiones con duplicados exactos')
    return data

def evaluate_bpb(model,rows,bos):
    total_nll=0.; total_bytes=total_tokens=0
    with torch.inference_mode():
        for row in rows:
            ids=row['ids']; x=torch.tensor([[bos]+ids],dtype=torch.long,device='cuda')
            with torch.autocast(device_type='cuda',dtype=torch.bfloat16):
                logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,:-1].float()
            target=x[0,1:]; total_nll+=float(F.cross_entropy(logits,target,reduction='sum'))
            total_tokens+=len(ids); total_bytes+=row['bytes']
    if not total_bytes or not total_tokens: raise ValueError('Evaluación vacía')
    return {'documents':len(rows),'bytes':total_bytes,'tokens':total_tokens,'nll_nats':total_nll,
            'bits_per_byte':total_nll/(math.log(2)*total_bytes),
            'protocol':'BOS; todos los tokens originales; sin padding ni truncamiento'}

def learning_rate(step,total,peak):
    if total<2 or not 0<=step<total or not math.isfinite(peak) or peak<=0: raise ValueError('Calendario inválido')
    warm=max(1,total//10)
    if step<warm: return peak*(.05+.95*step/warm)
    progress=(step-warm)/max(1,total-1-warm)
    return peak*(.1+.9*.5*(1+math.cos(math.pi*progress)))

def fingerprint():
    folder=Path(snapshot_download(MODEL,revision=REV,local_files_only=OFFLINE,
                                  allow_patterns=['*.safetensors','tokenizer.json','tokenizer_config.json']))
    weights={p.name:file_hash(p) for p in sorted(folder.glob('*.safetensors'))}
    if not weights: raise ValueError('Pesos base ausentes')
    return {'model':MODEL,'revision':REV,'weights_sha256':weights,
            'tokenizer_sha256':{p.name:file_hash(p) for p in (folder/'tokenizer.json',folder/'tokenizer_config.json') if p.exists()}}

def load_base():
    model=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE,dtype=torch.float32).to('cuda')
    model.config.use_cache=False
    return model

# Experimento de capacidad acotada: las dos matrices de atención de la última capa.
import importlib.metadata
import re
from peft import LoraConfig,get_peft_model

OUT=Path(os.getenv('ORYON_MERGE_DIR','./oryon-merge'))
MERGEKIT_REV='0f1423ecf0f06f46f17b045b333b6c445705390e'
MERGEKIT_ARCHIVE_SHA256='ff550a00e1fb8348eba63299c0bbc5cd10c36e4a029790d045ca5c74902fe730'
ADAPT_STEPS=4 if QUICK else 128
FISHER_DOCUMENTS=2 if QUICK else 32
COEFFICIENTS=[0.,.5,1.] if QUICK else [0.,.25,.5,.75,1.]
DENSITIES=[.25,.5,1.]

def selected_parameters(model):
    matches=[]
    for name,param in model.named_parameters():
        match=re.search(r'(?:^|\.)layers\.(\d+)\.self_attn\.(q_proj|v_proj)\.weight$',name)
        if match: matches.append((int(match.group(1)),match.group(2),name,param))
    if not matches: raise ValueError('No se encontró la arquitectura esperada')
    layer=max(x[0] for x in matches); selected=[x for x in matches if x[0]==layer]
    if len(selected)!=2 or {x[1] for x in selected}!={'q_proj','v_proj'}: raise ValueError('Se esperaban dos matrices')
    for p in model.parameters():p.requires_grad_(False)
    for _,_,_,p in selected:p.requires_grad_(True)
    return layer,{name:p for _,_,name,p in selected}

def snapshot(params): return {name:p.detach().cpu().clone() for name,p in params.items()}
def restore(params,values):
    if set(params)!=set(values): raise ValueError('Parámetros no coinciden')
    with torch.no_grad():
        for name,p in params.items():p.copy_(values[name].to(p.device))

def estimate_fisher(model,params,rows,bos,seed):
    # Etiquetas de cada contexto fijo muestreadas de la distribución del modelo.
    generator=torch.Generator(device='cuda').manual_seed(seed);fisher={k:torch.zeros_like(p,device='cpu') for k,p in params.items()}
    tokens=0;model.eval()
    for row in rows[:FISHER_DOCUMENTS]:
        x=torch.tensor([[bos]+row['ids']],device='cuda')
        model.zero_grad(set_to_none=True)
        with torch.autocast(device_type='cuda',dtype=torch.bfloat16):
            logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,:-1].float()
        logprobs=logits.log_softmax(-1)
        with torch.no_grad():labels=torch.multinomial(logprobs.exp(),1,generator=generator)
        score=logprobs.gather(1,labels).sum()
        gradients=torch.autograd.grad(score,tuple(params.values()))
        for (name,_),gradient in zip(params.items(),gradients):fisher[name]+=gradient.detach().cpu().square()
        tokens+=len(row['ids'])
    if not tokens: raise ValueError('Fisher sin tokens')
    for name in fisher:fisher[name]/=tokens
    return fisher,{'documents':min(len(rows),FISHER_DOCUMENTS),'tokens':tokens,'seed':seed,
                   'definition':'promedio por token de cuadrados del gradiente de la suma de log-probabilidades con etiquetas independientes muestreadas del modelo en prefijos fijos; no Fisher empírica con etiquetas observadas'}

def train_stage(model,train,bos,seed,params,anchor=None,fisher=None,lam=0.,replay=None):
    randomizer=random.Random(seed);optimizer=torch.optim.AdamW(list(params.values()),lr=5e-5)
    processed=0;count={'primary':0,'replay':0}
    if (anchor is None)!=(fisher is None): raise ValueError('EWC necesita ancla y Fisher')
    for step in range(ADAPT_STEPS):
        use_replay=replay is not None and randomizer.random()<.25
        pool=replay if use_replay else train;row=pool[randomizer.randrange(len(pool))]
        x=torch.tensor([[bos]+row['ids']],dtype=torch.long,device='cuda');optimizer.zero_grad(set_to_none=True)
        with torch.autocast(device_type='cuda',dtype=torch.bfloat16):
            logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,:-1].float()
        loss=F.cross_entropy(logits,x[0,1:],reduction='mean')
        if fisher is not None:
            penalty=sum((fisher[name].to(p.device)*(p-anchor[name].to(p.device)).square()).sum() for name,p in params.items())
            loss=loss+.5*lam*penalty
        if not torch.isfinite(loss):raise ValueError('Pérdida no finita')
        loss.backward();torch.nn.utils.clip_grad_norm_(list(params.values()),1.);optimizer.step()
        processed+=len(row['ids']);count['replay' if use_replay else 'primary']+=1
    return {'updates':ADAPT_STEPS,'tokens':processed,'documents':count,'lambda':lam,'seed':seed}

def metrics(model,data,bos):
    model.eval();return {d:evaluate_bpb(model,data[d]['test'],bos) for d in ('old','new')}

def mergekit_check():
    distribution=importlib.metadata.distribution('mergekit'); direct=distribution.read_text('direct_url.json')
    provenance=json.loads(direct) if direct else {}
    urls={f'https://github.com/arcee-ai/mergekit/archive/{MERGEKIT_REV}.zip',
          f'https://codeload.github.com/arcee-ai/mergekit/zip/{MERGEKIT_REV}'}
    archive=provenance.get('archive_info',{})
    archive_hash=archive.get('hashes',{}).get('sha256') or archive.get('hash','').removeprefix('sha256=')
    valid_archive=provenance.get('url') in urls and archive_hash==MERGEKIT_ARCHIVE_SHA256
    valid_git=(provenance.get('url') in ('https://github.com/arcee-ai/mergekit','https://github.com/arcee-ai/mergekit.git')
               and provenance.get('vcs_info',{}).get('commit_id')==MERGEKIT_REV)
    if not (valid_archive or valid_git): raise RuntimeError('Instala mergekit de la revisión y archivo fijados')
    from mergekit.merge_methods.base import TensorGroup
    from mergekit.merge_methods.generalized_task_arithmetic import GeneralizedTaskArithmeticMerge,ConsensusMethod
    from mergekit.sparsify import SparsificationMethod
    return TensorGroup,GeneralizedTaskArithmeticMerge,ConsensusMethod,SparsificationMethod,str(distribution.version)

def trim(delta,density):
    if density>=1:return delta.clone()
    if density<=0:return torch.zeros_like(delta)
    count=max(1,int(density*delta.numel())); order=torch.argsort(delta.abs().reshape(-1).float(),descending=True)[:count]
    mask=torch.zeros(delta.numel(),dtype=delta.dtype);mask[order]=1
    return delta*mask.reshape_as(delta)

def merge_own(base,a,b,method,coefficient,density,seed):
    da,db=a-base,b-base
    if method=='interpolation': return base+(1-coefficient)*da+coefficient*db
    if method=='task_arithmetic': return base+coefficient*(da+db)
    if method=='dare':
        if not 0<density<=1: raise ValueError('Densidad DARE inválida')
        torch.manual_seed(seed)
        ma=torch.bernoulli(torch.full_like(da,density));mb=torch.bernoulli(torch.full_like(db,density))
        return base+coefficient*(da*ma+db*mb)/density
    if method=='ties':
        da,db=trim(da,density),trim(db,density)
        sign=torch.where(da+db>=0,1.,-1.)
        ma=(da.sign()==sign);mb=(db.sign()==sign)
        denom=(ma.to(da.dtype)+mb.to(db.dtype)).clamp(min=1)
        return base+coefficient*(da*ma+db*mb)/denom
    raise ValueError('Método desconocido')

def merge_reference(base,a,b,method,coefficient,density,seed,api):
    TensorGroup,Generalized,Consensus,Sparse,_=api
    consensus=Consensus.sum if method=='ties' else None
    sparsity=Sparse.magnitude if method=='ties' else Sparse.random if method=='dare' else None
    merger=Generalized(consensus,sparsity,False,False,'explicit',None,None)
    weights={'a':1-coefficient if method=='interpolation' else 1.,'b':coefficient if method=='interpolation' else 1.}
    scale=1. if method=='interpolation' else coefficient/density if method=='dare' else coefficient
    group=TensorGroup.from_tensors([base,a,b],ids=['base','a','b'],base_index=0)
    torch.manual_seed(seed)
    return merger.merge_group(group,**{'weight':weights,'density':{'a':density,'b':density},'normalize':method=='ties',
                                      'rescale':False,'int8_mask':False,'lambda':scale})

def lora_stage(model,layer,train,bos,seed):
    torch.manual_seed(seed);torch.cuda.manual_seed_all(seed)
    adapter=get_peft_model(model,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.,bias='none',task_type='CAUSAL_LM',
                                           target_modules=['q_proj','v_proj'],layers_to_transform=[layer])).eval()
    params={n:p for n,p in adapter.named_parameters() if p.requires_grad}
    if not params or any('lora_' not in n for n in params):raise ValueError('Solo LoRA debe entrenarse')
    budget=train_stage(adapter,train,bos,seed,params)
    return adapter,budget

def make_stage(label,result): return {'id':label,'label':label,'metrics':result}

def merge_tests(model,params,base,a,b,data,bos,api,seed):
    measurements=[]
    for method in ('interpolation','task_arithmetic','ties','dare'):
        for density in (DENSITIES if method in ('ties','dare') else [1.]):
            for coefficient in COEFFICIENTS:
                ours={};theirs={};maximum=0.
                for name in base:
                    this_seed=(seed+int(sha(name)[:12],16))%(2**31-1)
                    own=merge_own(base[name],a[name],b[name],method,coefficient,density,this_seed)
                    reference=merge_reference(base[name],a[name],b[name],method,coefficient,density,this_seed,api)
                    error=float((own-reference).abs().max());maximum=max(maximum,error)
                    if error>2e-6:raise ValueError(f'Pesos mergekit distintos: {method} {name} {error}')
                    ours[name]=own;theirs[name]=reference
                restore(params,ours);own_metrics=metrics(model,data,bos)
                restore(params,theirs);ref_metrics=metrics(model,data,bos)
                for d in ('old','new'):
                    if abs(own_metrics[d]['bits_per_byte']-ref_metrics[d]['bits_per_byte'])>2e-5:
                        raise ValueError('Métrica propia distinta de mergekit')
                measurements.append({'method':method,'coefficient':coefficient,'density':density,
                                     'old':own_metrics['old'],'new':own_metrics['new'],
                                     'mergekit_metrics':ref_metrics,'max_weight_error':maximum})
    return measurements

def main():
    if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():raise RuntimeError('Se necesita CUDA y bfloat16')
    OUT.mkdir(parents=True,exist_ok=True);api=mergekit_check()
    tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
    data=prepare_data(tok);provenance=fingerprint();methods=[];all_fisher=[];saved_states=None
    from safetensors.torch import save_file
    for seed in SEEDS:
        random.seed(seed);np.random.seed(seed);torch.manual_seed(seed);torch.cuda.manual_seed_all(seed)
        model=load_base();layer,params=selected_parameters(model);base=snapshot(params);base_metrics=metrics(model,data,tok.bos_token_id)
        train_a=train_stage(model,data['old']['train'],tok.bos_token_id,seed,params)
        state_a=snapshot(params);after_a=metrics(model,data,tok.bos_token_id)
        fisher,fisher_meta=estimate_fisher(model,params,data['old']['train'],tok.bos_token_id,seed+101)
        all_fisher.append({'seed':seed,**fisher_meta,'parameter_names':list(params),
                           'sum':sum(float(x.sum()) for x in fisher.values())})
        for method,label,lam,replay in [('baseline','Sin protección',0.,False),('replay','Replay 25 %',0.,True),
                                       ('ewc_1','EWC λ=1',1.,False),('ewc_1000','EWC λ=1000',1000.,False)]:
            restore(params,state_a)
            budget=train_stage(model,data['new']['train'],tok.bos_token_id,seed+202,params,
                               anchor=state_a if method.startswith('ewc') else None,
                               fisher=fisher if method.startswith('ewc') else None,lam=lam,
                               replay=data['old']['train'] if replay else None)
            after_b=metrics(model,data,tok.bos_token_id)
            methods.append({'id':method,'label':label,'seed':seed,'stages':[make_stage('Base',base_metrics),
                            make_stage('Tras A',after_a),make_stage('Tras B',after_b)],
                            'training_a':train_a,'training_b':budget})
        restore(params,base)
        train_b=train_stage(model,data['new']['train'],tok.bos_token_id,seed+303,params)
        state_b=snapshot(params)
        if seed==SEEDS[0]:saved_states=(base,state_a,state_b)
        restore(params,state_a)
        adapter,lora_budget=lora_stage(model,layer,data['new']['train'],tok.bos_token_id,seed+202)
        after_lora=metrics(adapter,data,tok.bos_token_id)
        with adapter.disable_adapter(): disabled=metrics(adapter,data,tok.bos_token_id)
        for domain in ('old','new'):
            if abs(disabled[domain]['bits_per_byte']-after_a[domain]['bits_per_byte'])>2e-5:
                raise ValueError('Desactivar LoRA no recupera el modelo tras A')
        methods.append({'id':'lora','label':'LoRA activa','seed':seed,'stages':[make_stage('Base',base_metrics),
                        make_stage('Tras A',after_a),make_stage('Tras B',after_lora)],
                        'training_a':train_a,'training_b':lora_budget,'adapter_disabled':disabled,
                        'note':'LoRA modifica solo adaptador nuevo de la última capa; desactivarlo restaura el modelo tras A.'})
        model=adapter.unload();del adapter,model;gc.collect();torch.cuda.empty_cache()
    model=load_base();_,params=selected_parameters(model);base,state_a,state_b=saved_states
    save_file({f'base.{k}':v for k,v in base.items()}|{f'a.{k}':v for k,v in state_a.items()}|
              {f'b.{k}':v for k,v in state_b.items()},str(OUT/'task-weights.safetensors'))
    merged=merge_tests(model,params,base,state_a,state_b,data,tok.bos_token_id,api,SEEDS[0])
    source='WikiText-2 raw y AG News ciencia/tecnología; particiones oficiales y val por hash'
    dataset_sources={'old':{'id':OLD,'revision':OLD_REV,'config':'wikitext-2-raw-v1',
                            'licence':'CC BY-SA 3.0 y GFDL, según ficha'},
                     'new':{'id':NEW,'revision':NEW_REV,'label':3,'topic':'Science/Technology',
                            'licence':'desconocida según ficha'}}
    versions={'torch':str(torch.__version__),'transformers':str(transformers.__version__),
              'datasets':str(datasets.__version__),'numpy':str(np.__version__)}
    report={'source':source,'dataset_sources':dataset_sources,'versions':versions,
            'quick':QUICK,'model':provenance,'seeds':SEEDS,'data_seed':DATA_SEED,'tasks':[{'id':'old','label':'WikiText-2'},
                {'id':'new','label':'AG News ciencia/tecnología'}],
            'splits':{d:{s:[r['id'] for r in rows] for s,rows in parts.items()} for d,parts in data.items()},
            'methods':methods,'fisher':all_fisher,'task_weights_sha256':file_hash(OUT/'task-weights.safetensors'),
            'limits':'Solo q_proj y v_proj de la última capa se ajustan; LoRA usa más restricciones. Fisher Monte Carlo condicionada a prefijos observados, no Fisher empírica. Las ramas tienen pasos iguales pero no necesariamente mismos tokens. Test pequeño y una muestra por semilla no establecen una tendencia.'}
    merged_report={'quick':QUICK,'source':report['source'],'dataset_sources':dataset_sources,'versions':versions,
                   'model':provenance,'seed':SEEDS[0],
                   'mergekit_revision':MERGEKIT_REV,'mergekit_version':api[-1],
                   'conventions':'TIES poda por tensor con argsort y conserva signo de suma, empate positivo y media disjunta. DARE usa Bernoulli y reescala por 1/densidad; mergekit usa sparsify aleatorio con rescale desactivado y lambda ajustada. Normalización y semilla se comparten.',
                   'measurements':merged,'splits':report['splits'],'task_weights_sha256':report['task_weights_sha256']}
    write_json(OUT/'forgetting-report.json',report);write_json(OUT/'merge-report.json',merged_report)
    print('Informes:',OUT/'forgetting-report.json',OUT/'merge-report.json',flush=True)
    del model;gc.collect();torch.cuda.empty_cache()

if __name__=='__main__':main()
