"""Prepara dos archivos SFT pareados con una reserva pública compartida.

ORYON_PUBLIC_JSONL: JSONL público local con split train_sft/test_sft y messages.
Sin esa variable se usa UltraChat por streaming en una revisión fijada.
"""
import hashlib,json,os
from collections import Counter
from pathlib import Path
from tokenizers import Tokenizer
from huggingface_hub import hf_hub_download

OUT=Path(os.getenv('ORYON_SELF_DIR','./oryon-self-instruct'))
PUBLIC=os.getenv('ORYON_PUBLIC_JSONL','')
QUICK=os.getenv('ORYON_QUICK')=='1'
OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
MODEL='HuggingFaceTB/SmolLM2-135M';REV='93efa2f097d58c2a74874c7e644dbc9b0cee75a2'
MAX_CONTEXT=256 if QUICK else 1024

def tokenizer():
    local=Path.home()/'.cache/huggingface/hub/models--HuggingFaceTB--SmolLM2-135M/snapshots'/REV/'tokenizer.json'
    path=local if local.exists() else Path(hf_hub_download(MODEL,'tokenizer.json',revision=REV,local_files_only=OFFLINE))
    return Tokenizer.from_file(str(path))

def token_counts(tok,messages):
    special=tok.get_added_tokens_decoder();ids_special={i for i,t in special.items() if t.special};markers=[t.content for t in special.values() if t.special and t.content]
    if tok.token_to_id('<|im_start|>')!=1 or tok.token_to_id('<|im_end|>')!=2:raise ValueError('Plantilla incompatible')
    def plain(text):
        if any(s in text for s in markers):raise ValueError('Marcador especial')
        ids=tok.encode(text,add_special_tokens=False).ids
        if any(i in ids_special for i in ids) or tok.decode(ids,skip_special_tokens=False)!=text:raise ValueError('Ida y vuelta incompatible')
        return ids
    total=0;supervised=0
    for m in messages:
        content=plain(m['content']);total+=1+len(plain(m['role']+'\n'))+len(content)+1+len(plain('\n'))
        if m['role']=='assistant':supervised+=len(content)+1
    if total>MAX_CONTEXT or not supervised:raise ValueError('Fuera de contexto o sin objetivos')
    return total,supervised

def norm(text):return ' '.join(text.split()).casefold()
def fingerprint(messages):
    return {hashlib.sha256(norm(m['content']).encode('utf-8')).hexdigest() for m in messages if m['role']=='user'}
def clean(row):
    messages=row.get('messages')
    if not isinstance(messages,list) or not messages: return None
    if any(not isinstance(m,dict) or m.get('role') not in ('system','user','assistant') or not isinstance(m.get('content'),str) or not m['content'].strip() for m in messages):return None
    if not any(m['role']=='user' for m in messages) or not any(m['role']=='assistant' for m in messages):return None
    return [{'role':m['role'],'content':m['content']} for m in messages]

def streams():
    if PUBLIC:
        path=Path(PUBLIC);raw=path.read_bytes();digest=hashlib.sha256(raw).hexdigest()
        def rows(split):
            with path.open(encoding='utf-8') as f:
                for line in f:
                    if line.strip():
                        row=json.loads(line)
                        if row.get('split')==split:yield row
        return rows,{'kind':'jsonl','sha256':digest}
    from datasets import load_dataset
    from huggingface_hub import HfApi
    name='HuggingFaceH4/ultrachat_200k';revision=os.getenv('ORYON_SFT_DATA_REVISION') or HfApi().dataset_info(name,revision='main').sha
    if not revision:raise ValueError('No se pudo fijar la revisión del conjunto público')
    def rows(split):return iter(load_dataset(name,split=split,revision=revision,streaming=True))
    return rows,{'kind':'Hugging Face','id':name,'revision':revision}

def main():
    path=OUT/'synthetic-sft.jsonl'
    with path.open(encoding='utf-8') as f:synthetic=[json.loads(line) for line in f if line.strip()]
    if not synthetic:raise ValueError('No hay instrucciones sintéticas aceptadas')
    tok=tokenizer();rows,origin=streams();seen=set();validation=[];rejections=[]
    def reject(row,stage,reason):
        digest=hashlib.sha256(json.dumps(row,ensure_ascii=False,sort_keys=True).encode('utf-8')).hexdigest()
        rejections.append({'stage':stage,'prompt_id':row.get('prompt_id'),'row_sha256':digest,'reason':str(reason)})
    for row in rows('test_sft'):
        messages=clean(row)
        if not messages:reject(row,'validación','formato');continue
        try:token_counts(tok,messages)
        except ValueError as exc:reject(row,'validación',exc);continue
        keys=fingerprint(messages)
        if keys&seen:reject(row,'validación','solapamiento exacto');continue
        seen.update(keys);validation.append({'split':'test_sft','messages':messages,'prompt_id':row.get('prompt_id','public-test-'+str(len(validation)))})
        if len(validation)>=(8 if QUICK else 128):break
    if not validation:raise ValueError('No hay reserva pública válida')
    clean_synthetic=[];used=set(seen)
    for row in synthetic:
        messages=clean(row)
        if not messages:reject(row,'sintético','formato');continue
        try:token_counts(tok,messages)
        except ValueError as exc:reject(row,'sintético',exc);continue
        keys=fingerprint(messages)
        if keys&used:reject(row,'sintético','solapamiento exacto');continue
        used.update(keys);clean_synthetic.append({'split':'train_sft','messages':messages,'prompt_id':row['prompt_id']})
    if not clean_synthetic:raise ValueError('No quedan ejemplos sintéticos distintos de la reserva')
    public=[];used=set(seen)
    for row in rows('train_sft'):
        messages=clean(row)
        if not messages:reject(row,'público','formato');continue
        try:token_counts(tok,messages)
        except ValueError as exc:reject(row,'público',exc);continue
        keys=fingerprint(messages)
        if keys&used:reject(row,'público','solapamiento exacto');continue
        used.update(keys);public.append({'split':'train_sft','messages':messages,'prompt_id':row.get('prompt_id','public-train-'+str(len(public)))})
        if len(public)>=len(clean_synthetic):break
    n=min(len(public),len(clean_synthetic))
    if not n:raise ValueError('Sin ejemplos públicos para comparar')
    for row in clean_synthetic[n:]:reject(row,'sintético','sin pareja pública')
    results={}
    for name,train in [('synthetic',clean_synthetic[:n]),('public',public[:n])]:
        content=''.join(json.dumps(row,ensure_ascii=False)+'\n' for row in train+validation)
        path=OUT/(name+'-paired.jsonl');path.write_text(content,encoding='utf-8')
        totals=[token_counts(tok,row['messages']) for row in train]
        results[name]={'path':str(path),'sha256':hashlib.sha256(content.encode('utf-8')).hexdigest(),'train_rows':len(train),'validation_rows':len(validation),
                       'processed_tokens':sum(x[0] for x in totals),'supervised_tokens':sum(x[1] for x in totals)}
    rejection_content=''.join(json.dumps(row,ensure_ascii=False)+'\n' for row in rejections)
    rejection_path=OUT/'comparison-rejections.jsonl';rejection_path.write_text(rejection_content,encoding='utf-8')
    report={'public_source':origin,'tokenizer':{'id':MODEL,'revision':REV,'max_context':MAX_CONTEXT},'pairs':n,'validation_shared':True,'outputs':results,
            'rejections':{'path':str(rejection_path),'sha256':hashlib.sha256(rejection_content.encode('utf-8')).hexdigest(),
                          'counts':dict(Counter(x['stage']+': '+x['reason'] for x in rejections))},
            'limitations':'Coincidencias exactas por turno, no similitud semántica; el entrenador puede rechazar ejemplos adicionales. Comprueba sus conteos, tokens y pasos antes de comparar.'}
    (OUT/'comparison-data.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print('Parejas preparadas:',n,'reserva compartida:',len(validation),flush=True)

if __name__=='__main__':main()
