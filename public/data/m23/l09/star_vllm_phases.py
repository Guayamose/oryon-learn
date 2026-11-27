"""Opción prospectiva STaR: generación vLLM y SFT separados por procesos.

No mezcla resultados con el corredor Transformers. `--pilot` toma ocho problemas
de entrenamiento y usa dos de ellos para la comprobación, sin leer la reserva.
"""
import argparse
import gzip
import importlib.metadata
import json
import os
from pathlib import Path
import time
import uuid

os.environ.setdefault('VLLM_NO_USAGE_STATS','1')
os.environ.setdefault('DO_NOT_TRACK','1')
os.environ.setdefault('VLLM_WORKER_MULTIPROC_METHOD','spawn')
os.environ.setdefault('VLLM_USE_V2_MODEL_RUNNER','0')
os.environ.setdefault('VLLM_USE_FLASHINFER_SAMPLER','0')

from transformers import AutoTokenizer
import answer_extract_v2 as extractor
import train_generate_fast as extractor_helper
import star_local as star
import star_countdown as countdown_star
import countdown

MODEL_SHA='fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'
SEED_RULE='base + round*100000 + problem*16 + test*500000; rationalization +4000000; child +index'


def seed_for(family,round_id,split,i,rational=False):
    return (1000000 if family=='gsm8k' else 3100000)+round_id*100000+i*16+(500000 if split=='test' else 0)+(4000000 if rational else 0)


def load_rows(args):
    count=8 if args.pilot else 300
    if args.family=='countdown':
        training,test=countdown.make_tasks(300,200)
        return training[:count],training[:2] if args.pilot else test
    source=json.loads(Path(args.train_records).read_text(encoding='utf8'))
    training=[{'question':r['question'],'reference':extractor.extract(r['answer'])} for r in source[:count]]
    if len(training)!=count or any(r['reference'] is None for r in training):raise ValueError('Entrenamiento incompleto')
    if args.pilot:return training,training[:2]
    with gzip.open(args.test_samples,'rt',encoding='utf8') as stream:
        raw=[json.loads(line) for line in stream if line.strip()]
    test=[{'question':r['pregunta'],'reference':r['referencia']} for r in raw if r['problema']<200 and r['muestra']==0]
    if len(test)!=200:raise ValueError('Prueba reservada incompleta')
    return training,test


def protocol_for(args,base,training,test):
    model_sha=star.digest(base/'model.safetensors')
    if base.name!=star.REV or model_sha!=MODEL_SHA:raise ValueError('Revisión o pesos incompatibles')
    meta={'family':args.family,'pilot':args.pilot,'revision':star.REV,'model_sha256':model_sha,
          'model_metadata_sha256':{name:star.digest(base/name) for name in
                                   ('config.json','generation_config.json','tokenizer.json','tokenizer_config.json','vocab.json','merges.txt')},
          'train_count':len(training),'test_count':len(test),'rounds':3,'samples_per_problem':8,
          'rationalization_attempts':1,'examples_per_problem':2,'seed_rule':SEED_RULE,
          'seed_base':1000000 if args.family=='gsm8k' else 3100000,
          'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,'max_new_tokens':256,
          'backend':'vllm','vllm':importlib.metadata.version('vllm'),
          'torch':importlib.metadata.version('torch'),'transformers':importlib.metadata.version('transformers'),
          'peft':importlib.metadata.version('peft'),'groups_per_batch':4,
          'max_num_seqs':32,'max_model_len':1024,'kv_cache_mib':512,'gpu_memory_utilization':.35,'eager':False,
          'seed_caveat':'Las semillas identifican solicitudes; vLLM no garantiza identidad de tokens entre ejecuciones o particiones de lote.',
          'timing':'Segundos de cada llamada compartida divididos entre sus solicitudes; excluye carga y trabajo descartado.',
          'generator_sha256':star.digest(__file__),'training_code_sha256':star.digest(star.__file__),
          'extractor_sha256':star.digest(extractor.__file__),'extractor_helper_sha256':star.digest(extractor_helper.__file__),
          'countdown_sha256':star.digest(countdown.__file__),'countdown_training_sha256':star.digest(countdown_star.__file__),
          'pilot_test_scope':'primeros dos problemas de entrenamiento; no usar como resultado' if args.pilot else 'reservado'}
    if args.family=='gsm8k':
        meta['train_sha256']=star.digest(args.train_records)
        meta['test_sha256']=None if args.pilot else star.digest(args.test_samples)
    return meta


def prompt_for(family,row,rational=False):
    if family=='gsm8k':return star.prompt(row['question'],row['reference'] if rational else None)
    text=countdown.question(row)
    if rational:text+=' A known correct expression is '+row['witness']+'. Explain it and provide it in the requested format.'
    return text


def grade_sample(family,row,text,truncated):
    if family=='countdown':return countdown.rewards(text,row['numbers'],row['target'])
    answer=extractor.extract(text,truncated=truncated)
    return {'answer':answer,'correct':None if answer is None else int(answer==row['reference'])}


def validate_group(saved,family,row,round_id,split,i,tok=None):
    if family=='gsm8k':
        if saved.get('problem')!=i or saved.get('question')!=row['question'] or saved.get('reference')!=row['reference']:
            raise ValueError('Identidad GSM8K incompatible')
    elif saved.get('task')!=row:raise ValueError('Identidad Countdown incompatible')
    seed=seed_for(family,round_id,split,i)
    samples=saved['samples'];rational=saved['rationalizations']
    needed=split=='train' and not any(x['correct']==1 for x in samples)
    if (saved.get('batch_seed')!=seed or len(samples)!=8 or len(rational)!=int(needed) or
        saved.get('rationalization_seed')!=(seed+4000000 if needed else None)):
        raise ValueError('Grupo o semilla incompatibles')
    for offset,items in ((0,samples),(4000000,rational)):
        for j,item in enumerate(items):
            if (item.get('sample_seed')!=seed+offset+j or item.get('finish_reason') not in ('stop','length') or
                item['truncated']!=(item['finish_reason']=='length') or
                item['tokens_out']!=len(item['token_ids']) or item['tokens_out']>256 or item['tokens_in']<1 or
                (tok is not None and tok.decode(item['token_ids'],skip_special_tokens=True)!=item['text']) or
                any(item.get(k)!=v for k,v in grade_sample(family,row,item['text'],item['truncated']).items())):
                raise ValueError('Muestra, semilla o verificador incompatibles')


def validate_adapter(out,round_id,family):
    import hashlib
    adapter=out/f'adapter-{round_id}'
    completed=json.loads((adapter/'completed.json').read_text(encoding='utf8'))
    config=json.loads((adapter/'run_config.json').read_text(encoding='utf8'))
    peft=json.loads((adapter/'adapter_config.json').read_text(encoding='utf8'))
    examples=json.loads((out/f'training-{round_id-1}.json').read_text(encoding='utf8'))
    examples_sha=hashlib.sha256(json.dumps(examples,sort_keys=True,ensure_ascii=False).encode('utf8')).hexdigest()
    texts=[star.prompt(x['question']) if family=='gsm8k' else x['question'] for x in examples]
    prompt_sha=hashlib.sha256(json.dumps(texts,ensure_ascii=False).encode('utf8')).hexdigest()
    expected={'model_sha256':MODEL_SHA,'code_sha256':star.digest(star.__file__),'examples_sha256':examples_sha,
              'prompts_sha256':prompt_sha,'seed':41+round_id,'batch':4,'lr':2e-4,'max_length':768,'checkpoint_batches':25}
    if (not examples or completed['examples']!=len(examples) or completed['seed']!=41+round_id or
        star.digest(adapter/'adapter_model.safetensors')!=completed['adapter_sha256'] or
        any(config.get(key)!=value for key,value in expected.items()) or
        peft.get('r')!=8 or peft.get('lora_alpha')!=16 or peft.get('lora_dropout')!=.05 or
        set(peft.get('target_modules',[]))!={'q_proj','v_proj'}):
        raise ValueError('Adaptador o SFT incompatibles')
    return adapter


def record_phase(out,action,round_id,started,completed,detail):
    folder=out/'phase-timings';folder.mkdir(parents=True,exist_ok=True)
    star.save_json(folder/f'{uuid.uuid4().hex}.json',{'action':action,'round':round_id,
        'wall_seconds':time.perf_counter()-started,'completed':completed,'detail':detail,
        'scope':'Pared de la fase, incluye carga y CPU; bajo concurrencia no mide tiempo exclusivo ni utilización GPU.'})


def generate(args,base,out,rows,tok,llm=None,adapter_override=None):
    adapter_dir=None
    if adapter_override is not None:
        adapter_dir=Path(adapter_override)
    elif args.round:
        adapter_dir=validate_adapter(out,args.round,args.family)
    all_saved=True
    for i,row in enumerate(rows):
        path=out/f'{args.split}-{args.round}-{i:04d}.json'
        if path.exists():validate_group(json.loads(path.read_text(encoding='utf8')),args.family,row,args.round,args.split,i,tok)
        else:all_saved=False
    if all_saved:
        print(args.family,args.split,'ronda',args.round,'ya completa; sin recargar motor',flush=True)
        return llm
    from vllm import LLM,SamplingParams
    from vllm.lora.request import LoRARequest
    adapter=LoRARequest(f'star-round-{args.round}',args.round,str(adapter_dir.resolve())) if adapter_dir else None
    if llm is None:
        llm=LLM(model=str(base),tokenizer=str(base),dtype='bfloat16',max_model_len=1024,max_num_seqs=32,
                kv_cache_memory_bytes=512*1024*1024,gpu_memory_utilization=.35,enable_lora=True,max_lora_rank=8,enforce_eager=False,seed=2026)
    def run(items,rational):
        prompts=[];params=[]
        for i,row in items:
            ids=tok.apply_chat_template([{'role':'user','content':prompt_for(args.family,row,rational)}],
                                        add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids']
            if len(ids)+256>1024:raise ValueError('Contexto insuficiente')
            prompts.append({'prompt_token_ids':list(ids)})
            params.append(SamplingParams(n=1 if rational else 8,temperature=.8,top_p=.9,top_k=-1,
                                         repetition_penalty=1.1,max_tokens=256,
                                         seed=seed_for(args.family,args.round,args.split,i,rational)))
        started=time.perf_counter();outputs=llm.generate(prompts,params,lora_request=adapter,use_tqdm=False)
        seconds=(time.perf_counter()-started)/len(items)
        if len(outputs)!=len(items):raise ValueError('Lote incompleto')
        result=[]
        for (i,row),ids,response in zip(items,prompts,outputs):
            count=1 if rational else 8
            ordered=sorted(response.outputs,key=lambda item:item.index)
            if [x.index for x in ordered]!=list(range(count)):raise ValueError('Índices vLLM incompletos')
            sample=[]
            for j,item in enumerate(ordered):
                if item.finish_reason not in ('stop','length'):raise ValueError('Fin no reconocido')
                text=tok.decode(item.token_ids,skip_special_tokens=True);truncated=item.finish_reason=='length'
                sample.append({'text':text,**grade_sample(args.family,row,text,truncated),'tokens_in':len(ids['prompt_token_ids']),
                               'tokens_out':len(item.token_ids),'token_ids':list(item.token_ids),'truncated':truncated,
                               'finish_reason':item.finish_reason,'stop_reason':item.stop_reason,
                               'sample_seed':seed_for(args.family,args.round,args.split,i,rational)+j})
            result.append(sample)
        return result,seconds
    for start in range(0,len(rows),4):
        todo=[]
        for i in range(start,min(start+4,len(rows))):
            path=out/f'{args.split}-{args.round}-{i:04d}.json'
            if path.exists():validate_group(json.loads(path.read_text(encoding='utf8')),args.family,rows[i],args.round,args.split,i,tok)
            else:todo.append((i,rows[i]))
        if not todo:continue
        groups,seconds=run(todo,False)
        need=[item for item,group in zip(todo,groups) if args.split=='train' and not any(x['correct']==1 for x in group)]
        rational,rat_seconds=run(need,True) if need else ([],0.)
        by_index={item[0]:value for item,value in zip(need,rational)}
        for (i,row),group in zip(todo,groups):
            r=by_index.get(i,[]);seed=seed_for(args.family,args.round,args.split,i)
            identity=({'problem':i,'question':row['question'],'reference':row['reference']} if args.family=='gsm8k' else {'task':row})
            value={**identity,'samples':group,'rationalizations':r,'batch_seed':seed,
                   'rationalization_seed':seed+4000000 if r else None,'seconds':seconds,
                   'rationalization_seconds':rat_seconds if r else 0.}
            if args.family=='gsm8k':value['generation_seconds']=seconds
            validate_group(value,args.family,row,args.round,args.split,i,tok)
            star.save_json(out/f'{args.split}-{args.round}-{i:04d}.json',value)
        print(args.family,args.split,'ronda',args.round,'hasta',min(start+4,len(rows)),'de',len(rows),flush=True)
    return llm


def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--family',choices=('gsm8k','countdown'),required=True);ap.add_argument('--train-records');ap.add_argument('--test-samples')
    ap.add_argument('--pilot',action='store_true');ap.add_argument('--action',choices=('init','generate','generate-round','train','summarize'),required=True)
    ap.add_argument('--round',type=int,choices=range(4),default=0);ap.add_argument('--split',choices=('train','test'),default='test')
    args=ap.parse_args();base=Path(args.model_path);out=Path(args.output)
    if args.family=='gsm8k' and (not args.train_records or (not args.pilot and not args.test_samples)):ap.error('Faltan fuentes GSM8K')
    if args.action=='generate' and args.round==3 and args.split=='train':ap.error('No hay cuarta ronda de entrenamiento')
    if args.action=='train' and args.round==3:ap.error('No hay cuarto SFT')
    training,test=load_rows(args);protocol=protocol_for(args,base,training,test);out.mkdir(parents=True,exist_ok=True)
    manifest=out/'protocol.json'
    if manifest.exists():
        if json.loads(manifest.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo de otra ejecución')
    elif args.action=='init':star.save_json(manifest,protocol)
    else:raise ValueError('Inicializa antes la campaña')
    if args.action=='init':return
    if args.action=='summarize':
        if args.family=='gsm8k':star.summarize(out,args.round,len(test))
        else:countdown_star.summarize(out,args.round,test)
        return
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token
    if args.action=='generate-round':
        started=time.perf_counter();complete=False;llm=None
        try:
            args.split='test';llm=generate(args,base,out,test,tok)
            if args.family=='gsm8k':star.summarize(out,args.round,len(test))
            else:countdown_star.summarize(out,args.round,test)
            if args.round<3:
                args.split='train';llm=generate(args,base,out,training,tok,llm=llm)
            complete=True
        finally:
            record_phase(out,'generate-round',args.round,started,complete,
                         'Una instancia vLLM para test y train si hay grupos pendientes; interrupciones forzadas pueden no registrarse.')
        return
    if args.action=='generate':
        generate(args,base,out,training if args.split=='train' else test,tok);return
    for i,row in enumerate(training):
        validate_group(json.loads((out/f'train-{args.round}-{i:04d}.json').read_text(encoding='utf8')),
                       args.family,row,args.round,'train',i,tok)
    examples=(star.build_dataset(out,args.round,len(training)) if args.family=='gsm8k'
              else countdown_star.examples(out,args.round,training))
    file=out/f'training-{args.round}.json'
    if file.exists() and json.loads(file.read_text(encoding='utf8'))!=examples:raise ValueError('Ejemplos alterados')
    if not file.exists():star.save_json(file,examples)
    adapter=out/f'adapter-{args.round+1}'
    if (adapter/'completed.json').exists():
        started=time.perf_counter()
        validate_adapter(out,args.round+1,args.family)
        record_phase(out,'train',args.round,started,True,
                     'Adaptador ya completo; esta comprobación no mide el tiempo de su SFT previo.')
    else:
        formatter=star.prompt if args.family=='gsm8k' else lambda text:text
        started=time.perf_counter();complete=False
        try:
            star.train(base,tok,examples,adapter,seed=42+args.round,format_prompt=formatter);complete=True
        finally:
            record_phase(out,'train',args.round,started,complete,
                         'Incluye la carga SFT y CPU; una interrupción forzada puede no registrarse.')


if __name__=='__main__':main()
