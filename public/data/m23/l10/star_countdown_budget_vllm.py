"""STaR Countdown prospectivo con demostración disjunta y 7200 muestras train.

Las primarias y racionalizaciones consumen un presupuesto común. El ejemplo
solo se da al generar train; SFT y test reciben el enunciado original. Una ronda
sin ejemplos conserva la política previa. Test interno no consume presupuesto.
"""
import argparse,hashlib,importlib.metadata,json,math,os,time
from pathlib import Path
os.environ.setdefault('VLLM_NO_USAGE_STATS','1')
os.environ.setdefault('DO_NOT_TRACK','1')
os.environ.setdefault('VLLM_WORKER_MULTIPROC_METHOD','spawn')
os.environ.setdefault('VLLM_USE_V2_MODEL_RUNNER','0')
os.environ.setdefault('VLLM_USE_FLASHINFER_SAMPLER','0')
from transformers import AutoTokenizer
import countdown
import star_local as star
import star_vllm_phases as old

BUDGET=7200
DEMO_TASK={'numbers':[1,2,3,4],'target':10,'witness':'((1+2)+(3+4))'}
DEMO=('Example of the required output format for a different problem: numbers 1, 2, 3, 4; target 10.\n'
      '<think>1+2=3 and 3+4=7; 3+7=10.</think><answer>((1+2)+(3+4))</answer>\n'
      'Now solve the following new problem independently, using only its numbers:\n')
DEMO_OUTPUT='<think>1+2=3 and 3+4=7; 3+7=10.</think><answer>((1+2)+(3+4))</answer>'

def canonical(value):return json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode('utf8')
def digest_data(value):return hashlib.sha256(canonical(value)).hexdigest()
def seed(r,split,i,rational=False):return old.seed_for('countdown',r,split,i,rational)
def prompt(task,split,rational=False):
    text=(DEMO if split=='train' else '')+countdown.question(task)
    if rational:text+=' A known correct expression is '+task['witness']+'. Explain it and provide it in the requested format.'
    return text

def specification(base,train,test):
    if base.name!=star.REV or star.digest(base/'model.safetensors')!=old.MODEL_SHA:raise ValueError('Modelo diferente')
    if countdown.rewards(DEMO_OUTPUT,DEMO_TASK['numbers'],DEMO_TASK['target'])['correct']!=1:raise ValueError('Ejemplo incorrecto')
    key=(sorted(DEMO_TASK['numbers']),DEMO_TASK['target'])
    if any((sorted(t['numbers']),t['target'])==key for t in train+test):raise ValueError('Ejemplo coincide con las particiones')
    return {'family':'countdown','variant':'fewshot-train-budget7200-v1','revision':star.REV,'model_sha256':old.MODEL_SHA,
      'model_metadata_sha256':{name:star.digest(base/name) for name in ('config.json','generation_config.json','tokenizer.json','tokenizer_config.json','vocab.json','merges.txt')},
      'code_sha256':star.digest(__file__),'helper_sha256':star.digest(old.__file__),'countdown_sha256':star.digest(countdown.__file__),
      'training_code_sha256':star.digest(star.__file__),'train_tasks_sha256':digest_data(train),'test_tasks_sha256':digest_data(test),
      'train_count':300,'test_count':200,'rounds':3,'train_sample_budget':BUDGET,'max_primary_per_problem':8,
      'max_rationalizations_per_problem':1,'max_examples_per_problem':2,'internal_test_samples_per_problem':8,
      'sample_accounting':'Cada salida primaria o racionalización persistida cuenta una muestra; test y trabajo descartado se informan aparte.',
      'allocation':'Problemas 0..299 por ronda. Se asignan hasta 8 primarias y, si ninguna acierta y queda saldo, una racionalización. Se detiene al gastar el saldo, con posible grupo final parcial.',
      'batch_rule':'Se agrupan hasta cuatro problemas solo con saldo >= 9 por cada grupo; con menos se genera un único grupo.',
      'empty_round':'No hay ajuste vacío: conservar política previa o base y dejar marcador.',
      'demo_task':DEMO_TASK,'demo_text_sha256':hashlib.sha256(DEMO.encode()).hexdigest(),
      'demo_scope':'Solo generación train; SFT, evaluación interna y comparación final usan el prompt original sin ejemplo.',
      'seed_rule':old.SEED_RULE,'seed_base':3100000,'backend':'vllm','vllm':importlib.metadata.version('vllm'),
      'torch':importlib.metadata.version('torch'),'transformers':importlib.metadata.version('transformers'),'peft':importlib.metadata.version('peft'),
      'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,'max_new_tokens':256,'max_model_len':1024,
      'groups_per_batch':4,'max_num_seqs':32,'kv_cache_mib':512,'gpu_memory_utilization':.35,'eager':False,
      'reproducibility':'Semillas por solicitud; vLLM no garantiza identidad entre particiones o reinicios. Una interrupción puede descartar muestras en vuelo: coste físico adicional desconocido, no incluido en las 7200 persistidas.'}

def read(path):return json.loads(Path(path).read_text(encoding='utf8'))
def policy(root,round_id):
    if round_id==0:return {'source':'base','adapter_round':None,'adapter_sha256':None}
    marker=read(root/f'policy-{round_id}.json')
    if marker['source']=='base':
        if marker['adapter_round'] is not None or marker['adapter_sha256'] is not None:raise ValueError('Política base incompatible')
    elif marker['source']=='adapter':
        k=marker['adapter_round']
        if type(k) is not int or not 1<=k<=round_id:raise ValueError('Ronda de adaptador inválida')
        directory=old.validate_adapter(root,k,'countdown')
        if star.digest(directory/'adapter_model.safetensors')!=marker['adapter_sha256']:raise ValueError('Adaptador alterado')
    else:raise ValueError('Fuente de política desconocida')
    return {k:marker[k] for k in ('source','adapter_round','adapter_sha256')}

def validate_sample(item,task,expected_seed,tok,input_tokens):
    if (item.get('sample_seed')!=expected_seed or item.get('finish_reason') not in ('stop','length') or
        item.get('truncated')!=(item['finish_reason']=='length') or item.get('tokens_out')!=len(item.get('token_ids',[])) or
        item['tokens_out']>256 or item.get('tokens_in')!=input_tokens or tok.decode(item['token_ids'],skip_special_tokens=True)!=item.get('text') or
        any(item.get(k)!=x for k,x in countdown.rewards(item['text'],task['numbers'],task['target']).items())):
        raise ValueError('Muestra o verificador incompatibles')

def validate_group(row,task,r,split,i,tok,remaining=None,current=None):
    samples=row['samples'];rational=row['rationalizations'];base=seed(r,split,i)
    if (row.get('task')!=task or row.get('batch_seed')!=base or
        any(type(row.get(key)) not in (float,int) or not math.isfinite(row[key]) or row[key]<0 for key in ('seconds','rationalization_seconds'))):
        raise ValueError('Grupo o tiempo incompatible')
    if split=='test':expected=8;need=False
    else:
        if remaining is None or remaining<=0:raise ValueError('Saldo inválido')
        expected=min(8,remaining);need=not any(x['correct']==1 for x in samples) and remaining>expected
    if len(samples)!=expected or len(rational)!=int(need) or row.get('rationalization_seed')!=(base+4000000 if need else None):raise ValueError('Tamaño, racionalización o saldo incorrectos')
    primary_prompt=prompt(task,split);rational_prompt=prompt(task,split,True) if need else None
    if (row.get('policy')!=current or row.get('prompt_sha256')!=hashlib.sha256(primary_prompt.encode()).hexdigest() or
        row.get('rationalization_prompt_sha256')!=(hashlib.sha256(rational_prompt.encode()).hexdigest() if need else None)):
        raise ValueError('Política o prompt incompatibles')
    tokens=lambda text:len(tok.apply_chat_template([{'role':'user','content':text}],add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids'])
    primary_tokens=tokens(primary_prompt);rational_tokens=tokens(rational_prompt) if need else None
    for j,item in enumerate(samples):validate_sample(item,task,base+j,tok,primary_tokens)
    for j,item in enumerate(rational):validate_sample(item,task,base+4000000+j,tok,rational_tokens)
    return len(samples)+len(rational)

def prior_spend(root,train,r,tok):
    used=0
    for previous in range(r+1):
        missing=False;count=0;current=policy(root,previous)
        for i,task in enumerate(train):
            file=root/f'train-{previous}-{i:04d}.json'
            if not file.exists():missing=True;continue
            if missing:raise ValueError('Hueco en orden de entrenamiento')
            used+=validate_group(read(file),task,previous,'train',i,tok,BUDGET-used,current)
            count+=1
        if previous<r:
            if not (root/f'policy-{previous+1}.json').exists():raise ValueError('Ronda previa sin política')
            if previous<2 and count!=300:raise ValueError('Ronda previa incompleta')
            if previous==2 and used!=BUDGET:raise ValueError('Presupuesto no agotado')
            verify_transition(root,previous,train,used,current)
    return used

def selected(root,r,train):
    examples=[]
    for i,task in enumerate(train):
        file=root/f'train-{r}-{i:04d}.json'
        if not file.exists():continue
        row=read(file);seen=set()
        for s in row['samples']+row['rationalizations']:
            key=' '.join(s['text'].lower().split())
            if s['correct']!=1 or key in seen:continue
            seen.add(key);examples.append({'problem':i,'question':countdown.question(task),'text':s['text']})
            if len(seen)==2:break
    return examples

def verify_transition(root,r,train,used,previous):
    file=root/f'training-{r}.json';marker=root/f'policy-{r+1}.json'
    examples=selected(root,r,train)
    if not file.exists() or read(file)!=examples or not marker.exists():raise ValueError('Ejemplos o marcador ausentes o alterados')
    saved=read(marker)
    if saved.get('training_examples')!=len(examples) or saved.get('updated')!=bool(examples) or saved.get('logical_samples_used')!=used:
        raise ValueError('Transición de política incompatible')
    current=policy(root,r+1)
    if (not examples and current!=previous) or (examples and (current['source']!='adapter' or current['adapter_round']!=r+1)):
        raise ValueError('Política posterior incompatible')
    return current

def generate(root,base,r,split,tasks,tok,llm=None):
    current=policy(root,r);used=prior_spend(root,countdown.make_tasks(300,200)[0],r,tok)
    done=True;missing_test=False
    for i,task in enumerate(tasks):
        file=root/f'{split}-{r}-{i:04d}.json'
        if file.exists() and split=='test':
            if missing_test:raise ValueError('Hueco en orden de test')
            validate_group(read(file),task,r,split,i,tok,current=current)
        elif not file.exists() and split=='test':missing_test=True;done=False
        elif not file.exists() and (split=='test' or used<BUDGET):done=False
    if done:return llm
    from vllm import LLM,SamplingParams
    from vllm.lora.request import LoRARequest
    if llm is None:llm=LLM(model=str(base),tokenizer=str(base),dtype='bfloat16',max_model_len=1024,max_num_seqs=32,
                           kv_cache_memory_bytes=512*1024*1024,gpu_memory_utilization=.35,enforce_eager=False,
                           enable_lora=True,max_lora_rank=8,seed=2026)
    adapter=None if current['source']=='base' else LoRARequest('policy',current['adapter_round'],str(root/f"adapter-{current['adapter_round']}"))
    def batch(items,rational=False):
        prompts=[];params=[]
        for i,task,n in items:
            ids=tok.apply_chat_template([{'role':'user','content':prompt(task,split,rational)}],add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids']
            if len(ids)+256>1024:raise ValueError('Contexto insuficiente')
            prompts.append({'prompt_token_ids':list(ids)})
            params.append(SamplingParams(n=n,temperature=.8,top_p=.9,top_k=-1,repetition_penalty=1.1,max_tokens=256,seed=seed(r,split,i,rational)))
        start=time.perf_counter();outputs=llm.generate(prompts,params,lora_request=adapter,use_tqdm=False);seconds=(time.perf_counter()-start)/len(items)
        if len(outputs)!=len(items):raise ValueError('Lote incompleto')
        groups=[]
        for (i,task,n),ids,response in zip(items,prompts,outputs):
            ordered=sorted(response.outputs,key=lambda x:x.index)
            if [x.index for x in ordered]!=list(range(n)):raise ValueError('Índices inválidos')
            rows=[]
            for j,item in enumerate(ordered):
                text=tok.decode(item.token_ids,skip_special_tokens=True)
                rows.append({'text':text,**countdown.rewards(text,task['numbers'],task['target']),'tokens_in':len(ids['prompt_token_ids']),
                    'tokens_out':len(item.token_ids),'token_ids':list(item.token_ids),'truncated':item.finish_reason=='length',
                    'finish_reason':item.finish_reason,'stop_reason':item.stop_reason,'sample_seed':seed(r,split,i,rational)+j})
            groups.append(rows)
        return groups,seconds
    i=0
    while i<len(tasks):
        path=root/f'{split}-{r}-{i:04d}.json'
        if path.exists():
            if split=='test':validate_group(read(path),tasks[i],r,split,i,tok,current=current)
            i+=1;continue
        if split=='train' and used>=BUDGET:break
        remaining=BUDGET-used
        count=min(4,len(tasks)-i) if split=='test' else min(4,len(tasks)-i,remaining//9) if remaining>=9 else 1
        items=[]
        for j in range(i,i+count):
            file=root/f'{split}-{r}-{j:04d}.json'
            if file.exists():break
            n=8 if split=='test' or remaining>=9*count else min(8,remaining)
            items.append((j,tasks[j],n))
        if not items:raise ValueError('Orden de archivos incompatible')
        groups,seconds=batch(items)
        needs=[item for item,g in zip(items,groups) if split=='train' and not any(x['correct']==1 for x in g) and remaining>sum(x[2] for x in items)]
        rational,rat_seconds=batch([(j,t,1) for j,t,_ in needs],True) if needs else ([],0.)
        by_index={item[0]:value for item,value in zip(needs,rational)}
        for (j,task,n),group in zip(items,groups):
            extra=by_index.get(j,[]);row={'task':task,'samples':group,'rationalizations':extra,'batch_seed':seed(r,split,j),
               'rationalization_seed':seed(r,split,j,True) if extra else None,'seconds':seconds,'rationalization_seconds':rat_seconds if extra else 0.,
               'policy':current,'prompt_sha256':hashlib.sha256(prompt(task,split).encode()).hexdigest(),
               'rationalization_prompt_sha256':hashlib.sha256(prompt(task,split,True).encode()).hexdigest() if extra else None}
            spent=validate_group(row,task,r,split,j,tok,BUDGET-used if split=='train' else None,current)
            star.save_json(root/f'{split}-{r}-{j:04d}.json',row)
            if split=='train':used+=spent
        i+=len(items);print(split,'ronda',r,'hasta',i,'de',len(tasks),'saldo',BUDGET-used if split=='train' else 'no aplicable',flush=True)
    return llm

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--action',choices=('init','generate-round','train'),required=True);ap.add_argument('--round',type=int,choices=range(4),default=0);args=ap.parse_args()
    if args.action=='train' and args.round==3:ap.error('No hay cuarto ajuste')
    base=Path(args.model_path);root=Path(args.output);train,test=countdown.make_tasks(300,200);expected=specification(base,train,test)
    root.mkdir(parents=True,exist_ok=True);manifest=root/'protocol.json'
    if manifest.exists():
        if read(manifest)!=expected:raise ValueError('Protocolo diferente')
    elif args.action=='init':star.save_json(manifest,expected)
    else:raise ValueError('Inicializa antes')
    if args.action=='init':return
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token
    if args.action=='generate-round':
        started=time.perf_counter();complete=False;llm=None
        try:
            llm=generate(root,base,args.round,'test',test,tok)
            if args.round<3:llm=generate(root,base,args.round,'train',train,tok,llm)
            complete=True
        finally:old.record_phase(root,'generate-round',args.round,started,complete,'Incluye carga y CPU; trabajo en vuelo descartado no puede estimarse con precisión.')
        return
    used=prior_spend(root,train,args.round,tok)
    current=policy(root,args.round)
    for i,task in enumerate(test):
        file=root/f'test-{args.round}-{i:04d}.json'
        if not file.exists():raise ValueError('Test interno incompleto')
        validate_group(read(file),task,args.round,'test',i,tok,current=current)
    count=sum((root/f'train-{args.round}-{i:04d}.json').exists() for i in range(300))
    if (args.round<2 and count!=300) or (args.round==2 and used!=BUDGET):raise ValueError('Recolección incompleta')
    examples=selected(root,args.round,train);file=root/f'training-{args.round}.json'
    if file.exists() and read(file)!=examples:raise ValueError('Ejemplos alterados')
    if not file.exists():star.save_json(file,examples)
    marker=root/f'policy-{args.round+1}.json';previous=policy(root,args.round);started=time.perf_counter();complete=False
    try:
        if marker.exists():
            verify_transition(root,args.round,train,used,previous)
        else:
            if examples:
                adapter=root/f'adapter-{args.round+1}'
                if not (adapter/'completed.json').exists():star.train(base,tok,examples,adapter,seed=42+args.round,format_prompt=lambda text:text)
                old.validate_adapter(root,args.round+1,'countdown')
                current={'source':'adapter','adapter_round':args.round+1,'adapter_sha256':star.digest(adapter/'adapter_model.safetensors')}
            else:current=previous
            star.save_json(marker,{**current,'updated':bool(examples),'training_examples':len(examples),'logical_samples_used':used})
        complete=True
    finally:old.record_phase(root,'train',args.round,started,complete,'SFT reinicia desde base si hay ejemplos; política anterior si no los hay.')

if __name__=='__main__':main()
