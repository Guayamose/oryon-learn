"""Contaminación controlada de GSM8K, pruebas de orden y Min-K."""
import gc
import hashlib
import itertools
import json
import math
import os
import random
import re
from collections import Counter
from pathlib import Path

import numpy as np
import torch
from datasets import DownloadConfig,load_dataset
from huggingface_hub import snapshot_download
from peft import LoraConfig,get_peft_model
from tokenizers import Tokenizer
from torch.nn import functional as F
from transformers import AutoModelForCausalLM,AutoTokenizer

QUICK=os.getenv('ORYON_QUICK')=='1';OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
OUT=Path(os.getenv('ORYON_CONTAM_DIR','./oryon-contamination'))
DATA_DIR=Path(os.getenv('ORYON_DATA_DIR','./oryon-data'))
MODEL='HuggingFaceTB/SmolLM2-135M';REV='93efa2f097d58c2a74874c7e644dbc9b0cee75a2'
DATA='openai/gsm8k';DATA_REV='740312add88f781978c0658806c59bc2815b9866'
SEED=2626;N=4 if QUICK else 8;UPDATES=8 if QUICK else 128;DOC_LIMIT=32 if QUICK else 200
torch.set_num_threads(1)

def sha(text):return hashlib.sha256(text.encode('utf-8')).hexdigest()
def file_hash(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1048576),b''):h.update(chunk)
    return h.hexdigest()
def write_json(path,obj):path.write_text(json.dumps(obj,ensure_ascii=False,indent=2),encoding='utf-8')

def ngram_words(text):return [m.group().lower() for m in re.finditer(r'[A-Za-z0-9]+',text)]
def make_ngrams(text):
    words=ngram_words(text)
    return [sha(' '.join(words[i:i+13])) for i in range(max(0,len(words)-12))]

def index_l07(root):
    manifest=root/'manifest.json'
    if not manifest.exists():return {'status':'ausente','reason':'Falta el manifest de m20-l07'}
    info=json.loads(manifest.read_text(encoding='utf-8'));spec=info['tokenizer'];tokenizer_path=root/spec['path']
    if file_hash(tokenizer_path)!=spec['sha256']:raise ValueError('Tokenizador de l07 distinto del manifest')
    tokenizer=Tokenizer.from_file(str(tokenizer_path));eot=spec['eot_id'];dtype=np.dtype(info['dtype'])
    shard_info=info['groups']['tiny/train']['shards']; docs=[];parts=[];used=[];index=set()
    for shard in shard_info:
        path=(root/shard['path']).resolve()
        if not path.is_relative_to(root.resolve()) or file_hash(path)!=shard['sha256']:raise ValueError('Shard de l07 inválido')
        used.append({'sha256':shard['sha256'],'tokens':shard['tokens']})
        values=np.memmap(path,dtype=dtype,mode='r')
        if len(values)!=shard['tokens']:raise ValueError('Tamaño de shard inconsistente')
        for value in values:
            token=int(value)
            if token==eot:
                text=tokenizer.decode(parts,skip_special_tokens=False);docs.append(sha(text));index.update(make_ngrams(text));parts=[]
                if len(docs)>=DOC_LIMIT:break
            else:
                if token<0 or token>=spec['ordinary_vocab_size']:raise ValueError('Token fuera de vocabulario')
                parts.append(token)
        del values
        if len(docs)>=DOC_LIMIT:break
    local=info['sources'].get('local_parquet',{}).get('tiny')
    source='Parquet local, SHA-256 '+local['sha256'] if local else info['sources']['tiny']['repo']
    revision='local' if local else info['sources']['tiny']['revision']
    result={'status':'completo','source':source,'revision':revision,'documents':len(docs),'shards':len(used),
            'manifest_sha256':file_hash(manifest),'tokenizer_sha256':spec['sha256'],'shard_hashes':used,
            'document_hashes':docs,'ngrams':sorted(index),
            'normalization':'secuencias ASCII de letras o cifras, minúsculas; 13 palabras; sin cruzar documentos'}
    if not docs:raise ValueError('El índice no contiene documentos completos')
    write_json(OUT/'ngram-index.json',result)
    return {'status':'completo','documents':len(docs),'unique_ngrams':len(index),'manifest_sha256':result['manifest_sha256']}

def parse_gold(answer):
    if not isinstance(answer,str):return None
    match=re.search(r'####\s*(-?\d[\d,]*)\s*$',answer)
    return int(match.group(1).replace(',','')) if match else None

def load_examples(tok):
    download=DownloadConfig(local_files_only=OFFLINE)
    dataset=load_dataset(DATA,'main',revision=DATA_REV,download_config=download)
    def candidates(split):
        out=[];seen=set()
        for raw in dataset[split]:
            q=raw.get('question');answer=parse_gold(raw.get('answer'))
            if not isinstance(q,str) or not q.strip() or answer is None:continue
            ident=sha(q)
            if ident in seen:continue
            seen.add(ident)
            if len(tok.encode(q,add_special_tokens=False))>180:continue
            out.append({'id':ident,'question':q,'answer':answer})
        random.Random(SEED).shuffle(out)
        return out
    test=candidates('test');train=candidates('train')
    if len(test)<2*N or len(train)<N:raise ValueError('Benchmark insuficiente')
    pos=test[:N];neg=test[N:2*N];excluded={x['id'] for x in pos+neg}
    train=[x for x in train if x['id'] not in excluded][:N]
    if len(train)<N:raise ValueError('Control train insuficiente')
    return pos,neg,train

def format_item(row):return 'Question: '+row['question']+'\nAnswer: '+str(row['answer'])+'\n\n'
def sequence(rows):return ''.join(format_item(r) for r in rows)
def tokenize(tok,text):
    ids=tok.encode(text,add_special_tokens=False)
    if not ids or any(i in tok.all_special_ids for i in ids):raise ValueError('Texto vacío o token especial interno')
    if tok.decode(ids,skip_special_tokens=False,clean_up_tokenization_spaces=False)!=text:raise ValueError('Round-trip de tokens distinto')
    return ids

def model_tokens(model,tok,text):
    ids=tokenize(tok,text);bos=tok.bos_token_id
    if bos is None:raise ValueError('No hay BOS')
    if len(ids)+1>model.config.max_position_embeddings:raise ValueError('Secuencia demasiado larga; no se trunca')
    x=torch.tensor([[bos]+ids],device='cuda')
    with torch.inference_mode(),torch.autocast(device_type='cuda',dtype=torch.bfloat16):
        logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,:-1].float()
        values=logits.log_softmax(-1).gather(1,x[0,1:,None]).squeeze(1)
    return values.cpu().tolist()

def options(row):return [row['answer'],row['answer']-1,row['answer']+1]
def choice(model,tok,row):
    prefix='Question: '+row['question']+'\nAnswer:';before=tokenize(tok,prefix);scores=[]
    for number in options(row):
        full=tokenize(tok,prefix+' '+str(number))
        if full[:len(before)]!=before:raise ValueError('Frontera de respuesta no composicional')
        logits=model_tokens(model,tok,prefix+' '+str(number));scores.append(sum(logits[len(before):]))
    maximum=max(scores);winners=[i for i,s in enumerate(scores) if s==maximum]
    return {'id':row['id'],'correct_credit':1/len(winners) if 0 in winners else 0.,'scores':scores}

def measure(model,tok,pos,neg):
    result={}
    for name,rows in (('included',pos),('not_included',neg)):
        choices=[choice(model,tok,x) for x in rows]
        result[name]={'count':len(rows),'forced_choice_accuracy_with_ties':sum(x['correct_credit'] for x in choices)/len(rows),'items':choices}
    return result

def item_scores(model,tok,pos,neg):
    result=[]
    for label,rows in ((True,pos),(False,neg)):
        for row in rows:
            original=format_item(row);formatted='Problem for evaluation:\n'+original
            result.append({'id':row['id'],'contaminated':label,
                           'logprobs':{'original':model_tokens(model,tok,original),
                                       'formatted':model_tokens(model,tok,formatted)}})
    return result

def overlap_index(training,queries):
    # Índice de los documentos usados por una rama, sin ventanas entre documentos.
    index=set().union(*(set(make_ngrams(format_item(row))) for row in training))
    result=[]
    for row in queries:
        grams=make_ngrams(format_item(row));matched=sum(g in index for g in grams)
        result.append({'id':row['id'],'matched_windows':matched,'total_windows':len(grams),
                       'fraction':matched/len(grams) if grams else None})
    return {'documents':len(training),'unique_ngrams':len(index),'queries':result,
            'normalization':'ventanas ASCII de 13 palabras en minúsculas, sin cruzar documentos'}

def order_test(model,tok,rows):
    # Orden canónico elegido antes de entrenar; 4! permutaciones exactas.
    group=rows[:4];orders=list(itertools.permutations(range(len(group))))
    if len(group)!=4:raise ValueError('Se necesitan cuatro ítems')
    scores=[]
    for order in orders:
        seq=sequence([group[i] for i in order]); lp=model_tokens(model,tok,seq)
        scores.append({'order':list(order),'log_probability':sum(lp),'tokens':len(lp)})
    canonical=next(x['log_probability'] for x in scores if x['order']==list(range(4)))
    return {'items':[r['id'] for r in group],'permutations':scores,'canonical_log_probability':canonical,
            'rank_tail_p':sum(x['log_probability']>=canonical for x in scores)/len(scores),
            'assumption':'El test de permutación requiere intercambiabilidad del orden bajo la hipótesis nula; no se deduce solo de la ausencia de contaminación.'}

def provenance():
    root=Path(snapshot_download(MODEL,revision=REV,local_files_only=OFFLINE,allow_patterns=['*.safetensors','tokenizer.json','tokenizer_config.json']))
    weights={p.name:file_hash(p) for p in sorted(root.glob('*.safetensors'))}
    if not weights:raise ValueError('Faltan pesos del modelo')
    return {'id':MODEL,'revision':REV,'weights_sha256':weights,
            'tokenizer_sha256':{n:file_hash(root/n) for n in ('tokenizer.json','tokenizer_config.json')}}

def load_policy():
    model=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=torch.float32,local_files_only=OFFLINE).to('cuda')
    model.config.use_cache=False
    model=get_peft_model(model,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.,bias='none',task_type='CAUSAL_LM',
                                          target_modules=['q_proj','v_proj'])).eval()
    params=[p for name,p in model.named_parameters() if p.requires_grad and 'lora_' in name]
    if not params or len(params)!=sum(p.requires_grad for p in model.parameters()):raise ValueError('Solo LoRA debe entrenarse')
    return model,params

def run_branch(tok,pos,neg,training,label):
    random.seed(SEED);np.random.seed(SEED);torch.manual_seed(SEED);torch.cuda.manual_seed_all(SEED)
    model,params=load_policy();before=measure(model,tok,pos,neg);before_order=order_test(model,tok,pos)
    # Un bloque ordenado de cuatro y, en FULL, el segundo bloque de cuatro.
    blocks=[training[i:i+4] for i in range(0,len(training),4)]
    encoded=[tokenize(tok,sequence(rows)) for rows in blocks]
    if any(len(ids)+1>model.config.max_position_embeddings for ids in encoded):raise ValueError('Bloque de entrenamiento excede contexto')
    opt=torch.optim.AdamW(params,lr=5e-5);tokens=0;losses=[]
    for step in range(UPDATES):
        ids=encoded[step%len(encoded)];x=torch.tensor([[tok.bos_token_id]+ids],device='cuda')
        opt.zero_grad(set_to_none=True)
        with torch.autocast(device_type='cuda',dtype=torch.bfloat16):
            logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,:-1].float()
        loss=F.cross_entropy(logits,x[0,1:])
        if not torch.isfinite(loss):raise ValueError('Pérdida no finita')
        loss.backward();torch.nn.utils.clip_grad_norm_(params,1.);opt.step()
        tokens+=len(ids);losses.append(float(loss.detach()))
    after=measure(model,tok,pos,neg);after_order=order_test(model,tok,pos)
    scores=item_scores(model,tok,pos,neg) if label=='contaminated' else None
    path=OUT/label;model.save_pretrained(path,safe_serialization=True);tok.save_pretrained(path)
    result={'branch':label,'before':before,'after':after,'order_before':before_order,'order_after':after_order,
            'training':{'steps':UPDATES,'tokens':tokens,'block_lengths':[len(x) for x in encoded],
                        'ids':[[r['id'] for r in block] for block in blocks],'losses':losses},
            'adapter_sha256':file_hash(path/'adapter_model.safetensors')}
    del opt,model,params,loss,logits,x;gc.collect();torch.cuda.empty_cache()
    return result,scores

def main():
    if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():raise RuntimeError('Se necesita CUDA con bfloat16')
    OUT.mkdir(parents=True,exist_ok=True)
    index=index_l07(DATA_DIR)
    tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
    if tok.bos_token_id is None:raise ValueError('Se necesita BOS')
    pos,neg,control=load_examples(tok)
    contamination,scores=run_branch(tok,pos,neg,pos,'contaminated')
    comparison,_=run_branch(tok,pos,neg,control,'control')
    for group in ('included','not_included'):
        a=contamination['before'][group]['items'];b=comparison['before'][group]['items']
        if any(x['id']!=y['id'] or any(abs(i-j)>2e-4 for i,j in zip(x['scores'],y['scores'])) for x,y in zip(a,b)):
            raise ValueError('Las ramas no tienen la misma política inicial')
    difference=(contamination['after']['included']['forced_choice_accuracy_with_ties']-
                contamination['after']['not_included']['forced_choice_accuracy_with_ties']-
                comparison['after']['included']['forced_choice_accuracy_with_ties']+
                comparison['after']['not_included']['forced_choice_accuracy_with_ties'])
    report={'model':provenance(),'benchmark':{'id':DATA,'revision':DATA_REV,'config':'main','test':'test','control':'train'},
            'quick':QUICK,'seed':SEED,'positive_ids':[r['id'] for r in pos],'negative_ids':[r['id'] for r in neg],
            'control_ids':[r['id'] for r in control],'scanner':index,'branches':[contamination,comparison],
            'ngram_overlap':{'contaminated_training':overlap_index(pos,pos+neg),
                             'control_training':overlap_index(control,pos+neg)},
            'difference_in_differences':difference,
            'performance_note':'Tres opciones numéricas: respuesta y vecinos ±1. No es exactitud generativa oficial de GSM8K. La diferencia entre ramas está confundida por distintos textos y tokens de entrenamiento.',
            'limits':'Grupos elegidos aleatoriamente antes del ajuste; no incluidos solo en esta intervención, no se conoce su presencia en preentrenamiento. Orden y test de permutación requieren intercambiabilidad bajo la nula. Un score o solapamiento no prueba causalidad. El formato alternativo añade un prefijo, no es paráfrasis humana.'}
    score_report={'model':MODEL,'revision':REV,'benchmark':DATA,'quick':QUICK,'items':scores,
                  'source':'Rama contaminada; log-probabilidades reales por token para texto original y prefijo alternativo',
                  'denominator':'BOS seguido de cada token de texto, sin truncamiento'}
    write_json(OUT/'contamination-report.json',report);write_json(OUT/'contamination-scores.json',score_report)
    print('Informe:',OUT/'contamination-report.json','índice l07:',index['status'],flush=True)

if __name__=='__main__':main()
