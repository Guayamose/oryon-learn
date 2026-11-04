"""Generación local de instrucciones, filtro ROUGE-L y proyección de embeddings.

ORYON_QUICK=1 reduce el número de propuestas; ORYON_OFFLINE=1 exige caché.
ORYON_SELF_DIR elige el directorio de salida. No se ejecuta texto generado.
"""
import gc,hashlib,json,os,random,re,unicodedata
from pathlib import Path
import numpy as np
import torch
import transformers
from huggingface_hub import HfApi
from huggingface_hub.constants import HF_HUB_CACHE
from transformers import AutoModel,AutoModelForCausalLM,AutoTokenizer

SEED=1515; QUICK=os.getenv('ORYON_QUICK')=='1'; OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
OUT=Path(os.getenv('ORYON_SELF_DIR','./oryon-self-instruct'))
DEVICE='cuda' if torch.cuda.is_available() else 'cpu'
TARGET=12 if QUICK else int(os.getenv('ORYON_SELF_COUNT','5000'))
if TARGET<1:raise ValueError('ORYON_SELF_COUNT debe ser positivo')
MAX_ATTEMPTS=40 if QUICK else TARGET*8
THRESHOLD=.7
TOPICS=['everyday science','history','writing','basic arithmetic','programming concepts','geography','health literacy','data analysis','music','environment']
TEMPLATES=['Explain a basic concept about {} for a beginner.',
           'Create a short question and answer about {}.',
           'Summarize three key ideas about {}.',
           'Compare two common approaches related to {}.',
           'Design a short practice activity about {}.']
SEEDS=[template.format(topic) for topic in TOPICS for template in TEMPLATES]
assert len(SEEDS)==50
torch.set_num_threads(1)

def sha(text):return hashlib.sha256(text.encode('utf-8')).hexdigest()
def words(text):return re.findall(r'\w+',unicodedata.normalize('NFC',text).casefold(),flags=re.UNICODE)
def rouge_l(a,b):
    if not a or not b:return 0.
    if len(a)<len(b):a,b=b,a
    previous=[0]*(len(b)+1)
    for x in a:
        current=[0]
        for j,y in enumerate(b,1):current.append(previous[j-1]+1 if x==y else max(previous[j],current[-1]))
        previous=current
    return 2*previous[-1]/(len(a)+len(b))

def max_similarity(tokens,pool,threshold=None):
    best=0.
    for old in pool:
        if threshold is not None and 2*min(len(tokens),len(old))/(len(tokens)+len(old))<threshold:continue
        best=max(best,rouge_l(tokens,old))
        if threshold is not None and best>=threshold:return best
    return best

def resolve(name):
    cache=Path(HF_HUB_CACHE)/('models--'+name.replace('/','--')); snaps=cache/'snapshots'; main=cache/'refs'/'main'
    if OFFLINE:
        choices=[x for x in snaps.iterdir() if x.is_dir()] if snaps.exists() else []
        revision=main.read_text(encoding='utf-8').strip() if main.exists() else (choices[0].name if len(choices)==1 else None)
        if not revision or not (snaps/revision).is_dir():raise FileNotFoundError(f'Snapshot local no identificado: {name}')
        return str(snaps/revision),revision,snaps/revision
    revision=HfApi().model_info(name,revision='main').sha
    if not revision:raise ValueError('No se pudo fijar la revisión')
    return name,revision,snaps/revision

def hashes(snapshot):
    pats=('config.json','tokenizer.json','tokenizer_config.json','special_tokens_map.json','*.safetensors','pytorch_model*.bin')
    files=sorted({p for pattern in pats for p in snapshot.glob(pattern) if p.is_file()}); result={}
    if not any(p.suffix in ('.bin','.safetensors') for p in files):raise FileNotFoundError('Faltan pesos del snapshot')
    for path in files:
        h=hashlib.sha256()
        with path.open('rb') as f:
            for block in iter(lambda:f.read(1048576),b''):h.update(block)
        result[path.name]=h.hexdigest()
    return result

def parse_object(text):
    decoder=json.JSONDecoder()
    for m in re.finditer(r'\{',text):
        try:
            obj,_=decoder.raw_decode(text[m.start():])
            if isinstance(obj,dict):return obj
        except json.JSONDecodeError:pass
    return None

def quality(obj):
    if not isinstance(obj,dict):return 'json_inválido'
    instruction=obj.get('instruction'); answer=obj.get('output')
    if not isinstance(instruction,str) or not isinstance(answer,str):return 'campos_ausentes'
    instruction=instruction.strip();answer=answer.strip();n=len(words(instruction))
    if not 5<=n<=50 or not 2<=len(words(answer))<=200:return 'longitud'
    if instruction.casefold()==answer.casefold():return 'respuesta_repite_instrucción'
    if any(x in instruction.casefold() or x in answer.casefold() for x in ('<|im_start|>','<|im_end|>','<|endoftext|>')):return 'marcador_de_control'
    return None

@torch.inference_mode()
def generate():
    name='Qwen/Qwen2.5-0.5B-Instruct';load_id,revision,snapshot=resolve(name)
    tok=AutoTokenizer.from_pretrained(load_id,revision=revision,local_files_only=OFFLINE)
    model=AutoModelForCausalLM.from_pretrained(load_id,revision=revision,local_files_only=OFFLINE,
                torch_dtype=torch.float16 if DEVICE=='cuda' else torch.float32).to(DEVICE).eval()
    fingerprint=hashes(snapshot);teacher={'id':name,'revision':revision,'sha256':fingerprint}
    signature=sha(json.dumps({'seeds':SEEDS,'topics':TOPICS,'threshold':THRESHOLD,'temperature':.8,'top_p':.9,
                              'max_new_tokens':180,'torch':str(torch.__version__),'transformers':transformers.__version__,
                              'device':DEVICE,'protocol':'self-instruct-v1'},ensure_ascii=False,sort_keys=True))
    progress_path=OUT/'self-progress.json';candidates=[];accepted=[];rejected={};attempts=0
    if progress_path.exists():
        progress=json.loads(progress_path.read_text(encoding='utf-8'))
        if progress['seed']!=SEED or progress['target']!=TARGET or progress['attempt_limit']!=MAX_ATTEMPTS or progress['teacher']!=teacher or progress.get('signature')!=signature:
            raise ValueError('El progreso pertenece a otra configuración o revisión; utiliza otro directorio')
        candidates=progress['candidates'];accepted=[row for row in candidates if row['accepted_07']]
        rejected=progress['rejected'];attempts=progress['attempts']
    pool=list(SEEDS)+[row['instruction'] for row in accepted];pool_words=[words(s) for s in pool]
    for attempt in range(attempts,MAX_ATTEMPTS):
        if len(accepted)>=TARGET:break
        topic=TOPICS[attempt%len(TOPICS)];examples=random.Random(SEED+100000+attempt).sample(pool,min(4,len(pool)))
        prompt=('Create one new safe instructional task and a helpful answer. Return only a JSON object with string keys '
                '"instruction" and "output". Topic requested: '+topic+'. Avoid medical diagnosis and personal data. '
                'The task must differ from these examples:\n'+'\n'.join('- '+s for s in examples))
        inputs=tok.apply_chat_template([{'role':'user','content':prompt}],tokenize=True,add_generation_prompt=True,return_tensors='pt',return_dict=True).to(DEVICE)
        torch.manual_seed(SEED+attempt)
        out=model.generate(**inputs,max_new_tokens=180,do_sample=True,temperature=.8,top_p=.9,pad_token_id=tok.eos_token_id)
        raw=tok.decode(out[0,inputs['input_ids'].shape[1]:],skip_special_tokens=True,clean_up_tokenization_spaces=False)
        obj=parse_object(raw);reason=quality(obj)
        if reason:rejected[reason]=rejected.get(reason,0)+1
        else:
            instruction=obj['instruction'].strip();output=obj['output'].strip();tokens=words(instruction)
            similarity=max_similarity(tokens,pool_words,THRESHOLD)
            row={'instruction':instruction,'output':output,'prompt':prompt,'raw_generation':raw,'topic_requested':topic,'first_word':tokens[0],
                 'words':tokens,'attempt':attempt,'generation_seed':SEED+attempt,'sha256':sha(instruction),
                 'accepted_07':similarity<THRESHOLD}
            candidates.append(row)
            if row['accepted_07']:
                accepted.append(row);pool.append(instruction);pool_words.append(tokens)
        attempts=attempt+1
        progress={'seed':SEED,'target':TARGET,'attempt_limit':MAX_ATTEMPTS,'teacher':teacher,'signature':signature,
                  'attempts':attempts,'candidates':candidates,'rejected':rejected}
        temporary=progress_path.with_suffix('.tmp')
        temporary.write_text(json.dumps(progress,ensure_ascii=False),encoding='utf-8');os.replace(temporary,progress_path)
    del model,tok;gc.collect()
    if DEVICE=='cuda':torch.cuda.empty_cache()
    return candidates,accepted,rejected,teacher,attempts

@torch.inference_mode()
def embed(candidates):
    if not candidates:return [],None
    name='intfloat/multilingual-e5-small';load_id,revision,snapshot=resolve(name)
    tok=AutoTokenizer.from_pretrained(load_id,revision=revision,local_files_only=OFFLINE)
    model=AutoModel.from_pretrained(load_id,revision=revision,local_files_only=OFFLINE).to(DEVICE).eval()
    fingerprint=hashes(snapshot); chunks=[]
    for start in range(0,len(candidates),16):
        batch=['query: '+x['instruction'] for x in candidates[start:start+16]]
        inputs=tok(batch,padding=True,truncation=True,max_length=256,return_tensors='pt').to(DEVICE)
        hidden=model(**inputs).last_hidden_state;mask=inputs['attention_mask'].unsqueeze(-1)
        pooled=(hidden*mask).sum(1)/mask.sum(1).clamp_min(1);pooled=torch.nn.functional.normalize(pooled,p=2,dim=1)
        chunks.append(pooled.cpu().float().numpy())
    matrix=np.concatenate(chunks);del model,tok;gc.collect()
    if DEVICE=='cuda':torch.cuda.empty_cache()
    if len(matrix)<2:return [],{'id':name,'revision':revision,'sha256':fingerprint,'note':'PCA requiere al menos dos candidatos'}
    centered=matrix-matrix.mean(0);u,s,vt=np.linalg.svd(centered,full_matrices=False);xy=centered@vt[:2].T
    if xy.shape[1]<2:xy=np.pad(xy,((0,0),(0,2-xy.shape[1])))
    for j in range(2):
        index=np.argmax(np.abs(vt[j])) if j<len(vt) else 0
        if j<len(vt) and vt[j,index]<0:xy[:,j]*=-1
    result=[]
    for row,point in zip(candidates,xy):result.append({**row,'x':float(point[0]),'y':float(point[1])})
    return result,{'id':name,'revision':revision,'sha256':fingerprint,'pooling':'media con máscara, L2; prefijo query:',
                   'projection':'PCA sobre embeddings de los candidatos mostrados, centrados; signo fijado',
                   'singular_values':[float(x) for x in s[:2]]}

def main():
    OUT.mkdir(parents=True,exist_ok=True);candidates,accepted,rejected,teacher,attempts=generate()
    points,encoder=embed(candidates[:128]);report={'seed':SEED,'quick':QUICK,'requested':TARGET,'attempt_limit':MAX_ATTEMPTS,'attempts':attempts,
         'device':DEVICE,'torch':torch.__version__,'transformers':transformers.__version__,
         'sampling':{'temperature':.8,'top_p':.9,'max_new_tokens':180,'seed_per_attempt':'1515 + attempt'},
         'threshold':THRESHOLD,'seed_instructions':SEEDS,'candidate_count':len(candidates),'accepted_count':len(accepted),
         'rejected':rejected,'teacher':teacher,'encoder':encoder,'points':points,
         'note':'El control de umbral reevalúa los primeros 128 candidatos válidos, en orden, con el corpus fijo; no regenera instrucciones.'}
    (OUT/'self-instruct-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    with (OUT/'synthetic-sft.jsonl').open('w',encoding='utf-8') as f:
        for row in accepted:
            r={'split':'train_sft','messages':[{'role':'user','content':row['instruction']},{'role':'assistant','content':row['output']}],
               'prompt_id':'synthetic-'+row['sha256'],'source':'Qwen Self-Instruct simplificado','generation_seed':row['generation_seed']}
            f.write(json.dumps(r,ensure_ascii=False)+'\n')
    print('Candidatos válidos:',len(candidates),'aceptados:',len(accepted),'rechazos:',rejected,flush=True)
    print('Salidas:',OUT,flush=True)

if __name__=='__main__':main()
