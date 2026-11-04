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

def run_condition(tok,data,seed,peak,replay):
    random.seed(seed);np.random.seed(seed);torch.manual_seed(seed);torch.cuda.manual_seed_all(seed)
    chooser=random.Random(seed);model=load_base();optimizer=torch.optim.AdamW(model.parameters(),lr=peak)
    seen={'old':0,'new':0}; training_tokens=training_bytes=0; loss_history=[]
    history=[]
    def checkpoint_metrics(step):
        model.eval()
        return {'step':step,'old':evaluate_bpb(model,data['old']['validation'],tok.bos_token_id),
                'new':evaluate_bpb(model,data['new']['validation'],tok.bos_token_id),
                'training_tokens':training_tokens,'training_bytes':training_bytes,'seen_documents':dict(seen)}
    history.append(checkpoint_metrics(0))
    model.eval(); test_initial={'old':evaluate_bpb(model,data['old']['test'],tok.bos_token_id),
                                'new':evaluate_bpb(model,data['new']['test'],tok.bos_token_id)}
    for step in range(STEPS):
        model.train(); domain='old' if chooser.random()<replay else 'new'
        pool=data[domain]['train']; row=pool[chooser.randrange(len(pool))]; ids=row['ids']
        x=torch.tensor([[tok.bos_token_id]+ids],dtype=torch.long,device='cuda')
        lr=learning_rate(step,STEPS,peak)
        for group in optimizer.param_groups: group['lr']=lr
        optimizer.zero_grad(set_to_none=True)
        with torch.autocast(device_type='cuda',dtype=torch.bfloat16):
            logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,:-1].float()
        loss=F.cross_entropy(logits,x[0,1:],reduction='mean')
        if not torch.isfinite(loss): raise ValueError('Pérdida no finita')
        loss.backward();torch.nn.utils.clip_grad_norm_(model.parameters(),1.);optimizer.step()
        seen[domain]+=1;training_tokens+=len(ids);training_bytes+=row['bytes']
        loss_history.append({'step':step+1,'domain':domain,'lr':lr,'nll_per_token':float(loss.detach()),'id':row['id']})
        if step+1==STEPS or (step+1)%(2 if QUICK else 64)==0: history.append(checkpoint_metrics(step+1))
    model.eval(); test={'old':evaluate_bpb(model,data['old']['test'],tok.bos_token_id),
                        'new':evaluate_bpb(model,data['new']['test'],tok.bos_token_id)}
    run_id=f'seed-{seed}-lr-{peak:.0e}-replay-{round(replay*100)}'; saved=None
    if os.getenv('ORYON_SAVE_RUN','')==run_id:
        path=OUT/'checkpoints'/run_id; model.save_pretrained(path,safe_serialization=True);tok.save_pretrained(path)
        weights={p.name:file_hash(p) for p in sorted(path.glob('*.safetensors'))}
        if not weights: raise ValueError('No se guardaron pesos')
        saved={'path':str(path),'weights_sha256':weights,'note':'Solo inferencia; no incluye estado del optimizador.'}
    result={'id':run_id,'seed':seed,'peak_lr':peak,'replay_fraction':replay,'steps':STEPS,'history':history,
            'test_initial':test_initial,'test_final':test,'saved_checkpoint':saved,
            'training':{'tokens':training_tokens,'bytes':training_bytes,
                                          'documents_drawn':dict(seen),'losses':loss_history}}
    del optimizer,model,loss,logits,x;gc.collect();torch.cuda.empty_cache()
    return result

def main():
    if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported(): raise RuntimeError('Se necesita CUDA con bfloat16')
    OUT.mkdir(parents=True,exist_ok=True)
    tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
    data=prepare_data(tok); provenance=fingerprint();runs=[]
    for seed in SEEDS:
        for peak in PEAKS:
            for replay in REPLAYS: runs.append(run_condition(tok,data,seed,peak,replay))
    report={'quick':QUICK,'source':{'old':{'id':OLD,'revision':OLD_REV,'config':'wikitext-2-raw-v1',
                                           'licence':'CC BY-SA 3.0 y GFDL, según ficha'},
                                   'new':{'id':NEW,'revision':NEW_REV,'label':3,'topic':'Science/Technology',
                                          'licence':'desconocida según ficha'}},
            'model':provenance,'data_seed':DATA_SEED,'bos_id':tok.bos_token_id,
            'versions':{'torch':str(torch.__version__),'transformers':str(transformers.__version__),
                        'datasets':str(datasets.__version__),'numpy':str(np.__version__),
                        'device':torch.cuda.get_device_name()},
            'splits':{d:{s:[r['id'] for r in rows] for s,rows in parts.items()} for d,parts in data.items()},
            'config':{'max_tokens_per_document':MAX_TOKENS,'steps':STEPS,'peaks':PEAKS,'replays':REPLAYS,
                      'seeds':SEEDS,'schedule':'lineal 5 % a pico durante primera décima, coseno hasta 10 % del pico',
                      'trainable':'todos los pesos','precision':'pesos float32, autocast bfloat16','optimizer':'AdamW con valores por defecto'},
            'runs':runs,
            'limits':'WikiText es un proxy general, no prueba de pertenencia al preentrenamiento de SmolLM2. AG News de ciencia y tecnología es un dominio distinto, no una muestra representativa de todo el texto técnico. Las proporciones de replay se fijan en probabilidad por documento y se informan las frecuencias realizadas. Sin padding ni truncar; los bytes son los del texto UTF-8 original. Una prueba corta no demuestra olvido ni mejora.'}
    write_json(OUT/'continual-report.json',report)
    print('Informe:',OUT/'continual-report.json',flush=True)

if __name__=='__main__': main()
