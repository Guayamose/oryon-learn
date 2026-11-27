"""Pass@k: 200 problemas, 256 muestras por política, mediante vLLM en WSL.

Las salidas vLLM no son bit a bit equivalentes a Transformers. Usa el mismo
backend y configuración para ambas políticas, y conserva las dos campañas.
Requiere countdown.py de l09 en PYTHONPATH, snapshot revisado y, para la
política entrenada, el adaptador final validado de l10.
"""
import argparse,hashlib,importlib.metadata,json,os,time
from pathlib import Path
os.environ['VLLM_NO_USAGE_STATS']='1'
os.environ['DO_NOT_TRACK']='1'
os.environ['VLLM_WORKER_MULTIPROC_METHOD']='spawn'
os.environ['VLLM_USE_V2_MODEL_RUNNER']='0'
os.environ['VLLM_USE_FLASHINFER_SAMPLER']='0'
from countdown import make_tasks,question,rewards

REV='7ae557604adf67be50417f59c2c2f167def9a775'

def group_seed(problem,group):
    # vLLM 0.26 asigna a cada una de las ocho muestras seed + índice.
    return 4100000+problem*1000+group*8

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def save(path,value):
    tmp=path.with_suffix('.tmp');tmp.write_text(json.dumps(value,ensure_ascii=False),encoding='utf8');os.replace(tmp,path)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--adapter');ap.add_argument('--count',type=int,default=200);ap.add_argument('--samples',type=int,default=256)
    ap.add_argument('--pilot-adapter',help='Solo prueba de infraestructura, adaptador de dos pasos')
    ap.add_argument('--max-new-tokens',type=int,default=256)
    ap.add_argument('--batch-problems',type=int,default=4);ap.add_argument('--groups-per-call',type=int,default=8)
    ap.add_argument('--gpu-memory-utilization',type=float,default=.55);ap.add_argument('--eager',action='store_true')
    ap.add_argument('--kv-cache-mib',type=int,default=1536)
    args=ap.parse_args();base=Path(args.model_path)
    if base.name!=REV or not 1<=args.count<=200 or args.samples<8 or args.samples%8 or not 1<=args.max_new_tokens<=256 or args.batch_problems<1 or args.kv_cache_mib<1 or not 1<=args.groups_per_call<=args.samples//8:
        ap.error('Revisión o configuración inválida')
    if args.adapter and args.pilot_adapter:ap.error('El piloto no se mezcla con la política final')
    pilot=None
    if args.pilot_adapter:
        pilot=Path(args.pilot_adapter);smoke_meta=json.loads((pilot.parent/'completed.json').read_text(encoding='utf8'))
        smoke_protocol=json.loads((pilot.parent/'protocol.json').read_text(encoding='utf8'))
        if pilot.name!='final' or smoke_meta.get('steps')!=2 or smoke_protocol.get('steps')!=2 or smoke_protocol.get('train_count')!=8 or smoke_protocol.get('revision')!=REV or smoke_protocol.get('model_sha256')!=digest(base/'model.safetensors') or smoke_meta.get('adapter_sha256')!=digest(pilot/'adapter_model.safetensors'):
            raise ValueError('El piloto de infraestructura no coincide con su contrato')
    if args.adapter:
        adapter=Path(args.adapter);meta=json.loads((adapter.parent/'completed.json').read_text(encoding='utf8'))
        training=json.loads((adapter.parent/'protocol.json').read_text(encoding='utf8'))
        adapter_hash=digest(adapter/'adapter_model.safetensors')
        if adapter.name!='final' or meta.get('steps')!=900 or meta.get('adapter_sha256')!=adapter_hash:
            raise ValueError('El adaptador final no tiene 900 pasos o su hash no coincide')
        if training.get('revision')!=REV or training.get('model_sha256')!=digest(base/'model.safetensors') or training.get('steps')!=900 or training.get('train_count')!=300:
            raise ValueError('El protocolo de entrenamiento no corresponde a la campaña completa')
    else:adapter=None;adapter_hash=None
    import torch
    if not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    from transformers import AutoTokenizer,GenerationConfig
    from vllm import LLM,SamplingParams
    from vllm.lora.request import LoRARequest
    import countdown
    _,tasks=make_tasks(300,200);tasks=tasks[:args.count]
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    files=('config.json','tokenizer.json','tokenizer_config.json','generation_config.json','model.safetensors')
    protocol={'backend':'vllm','revision':REV,'model_sha256':digest(base/'model.safetensors'),
              'model_files_sha256':{name:digest(base/name) for name in files},'adapter_sha256':adapter_hash,
              'count':args.count,'samples':args.samples,'temperature':.8,'top_p':.9,'top_k':-1,
              'repetition_penalty':1.1,'max_tokens':args.max_new_tokens,'seed_rule':'4100000 + problem*1000 + group*8 + child_index (0..7)',
              'code_sha256':digest(__file__),'countdown_sha256':digest(countdown.__file__),
              'torch':torch.__version__,'vllm':importlib.metadata.version('vllm'),
              'batch_problems':args.batch_problems,'groups_per_call':args.groups_per_call,
              'gpu_memory_utilization':args.gpu_memory_utilization,'kv_cache_mib':args.kv_cache_mib,'eager':args.eager,
              'tokens_out_convention':'IDs devueltos por vLLM, sin añadir EOS terminal',
              'hardware':torch.cuda.get_device_name(),'enable_lora':True,'max_lora_rank':8}
    meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo diferente')
    if not meta.exists():save(meta,protocol)
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    eos=GenerationConfig.from_pretrained(base,local_files_only=True).eos_token_id
    eos=sorted(set(eos if isinstance(eos,list) else [eos])|{tok.eos_token_id})
    prompts=[]
    for task in tasks:
        encoded=tok.apply_chat_template([{'role':'user','content':question(task)}],add_generation_prompt=True,tokenize=True,return_dict=True)
        ids=encoded['input_ids']
        if not isinstance(ids,list) or not ids or not isinstance(ids[0],int):raise ValueError('Tokens de prompt inválidos')
        prompts.append({'prompt_token_ids':ids})
        if len(ids)+args.max_new_tokens>512:raise ValueError('La pregunta supera el contexto de 512')
    pending_by_problem={}
    for i,task in enumerate(tasks):
        pending_by_problem[i]=[]
        for group in range(args.samples//8):
            path=out/f'group-{i:04d}-{group:02d}.json'
            if path.exists():
                old=json.loads(path.read_text(encoding='utf8'))
                if old['task']!=task or len(old['samples'])!=8 or old['group']!=group:raise ValueError('Grupo guardado incompatible')
            else:pending_by_problem[i].append((i,group,path))
    # Cada llamada reúne varios prompts y varios grupos independientes por
    # prompt. En una reanudación, el plan solo contiene los grupos ausentes.
    pending=[]
    for start in range(0,len(tasks),args.batch_problems):
        ids=range(start,min(start+args.batch_problems,len(tasks)))
        for offset in range(0,args.samples//8,args.groups_per_call):
            for i in ids:
                pending.extend(x for x in pending_by_problem[i] if offset<=x[1]<offset+args.groups_per_call)
    def finalize(i):
        paths=[out/f'group-{i:04d}-{g:02d}.json' for g in range(args.samples//8)]
        if not all(path.exists() for path in paths):return False
        groups=[json.loads(path.read_text(encoding='utf8')) for path in paths]
        if any(group['task']!=tasks[i] or group['group']!=g or len(group['samples'])!=8 for g,group in enumerate(groups)):
            raise ValueError('Grupo incompatible al ensamblar')
        samples=[s for group in groups for s in group['samples']]
        save(out/f'test-{i:04d}.json',{'task':tasks[i],'samples':samples})
        return True
    if pending:
        llm=LLM(model=str(base),tokenizer=str(base),dtype='bfloat16',max_model_len=512,
                gpu_memory_utilization=args.gpu_memory_utilization,max_num_seqs=8*args.batch_problems*args.groups_per_call,
                kv_cache_memory_bytes=args.kv_cache_mib*1024**2,enforce_eager=args.eager,
                enable_prefix_caching=True,enable_lora=True,max_lora_rank=8,seed=2026)
        request=LoRARequest('grpo',1,str(adapter)) if adapter else None
        if pilot and not (out/'pilot-lora-smoke.json').exists():
            pilot_request=LoRARequest('piloto-dos-pasos',2,str(pilot))
            smoke=SamplingParams(n=8,temperature=.8,top_p=.9,top_k=-1,repetition_penalty=1.1,max_tokens=16,seed=4100000,stop_token_ids=eos,logprobs=5)
            outcome={}
            for name,lora in [('base',None),('piloto',pilot_request)]:
                output=llm.generate([prompts[0]],smoke,lora_request=lora,use_tqdm=False)[0]
                if len(output.outputs)!=8:raise ValueError('Smoke LoRA incompleto')
                outcome[name]={'tokens':[list(item.token_ids) for item in sorted(output.outputs,key=lambda item:item.index)],
                               'first_top':[{'id':int(k),'logprob':float(v.logprob)} for k,v in output.outputs[0].logprobs[0].items()]}
            save(out/'pilot-lora-smoke.json',{'scope':'infraestructura: adaptador piloto de dos pasos, no resultados GRPO finales',
                  'adapter_sha256':smoke_meta['adapter_sha256'],'prompt_ids':prompts[0]['prompt_token_ids'],'results':outcome})
            print('Smoke LoRA de dos pasos guardado; comienza solo la campaña base.',flush=True)
        width=args.batch_problems*args.groups_per_call
        for start in range(0,len(pending),width):
            batch=pending[start:start+width];started=time.perf_counter()
            settings=[SamplingParams(n=8,temperature=.8,top_p=.9,top_k=-1,repetition_penalty=1.1,
                       max_tokens=args.max_new_tokens,seed=group_seed(i,g),stop_token_ids=eos) for i,g,_ in batch]
            output=llm.generate([prompts[i] for i,_,_ in batch],settings,lora_request=request,use_tqdm=False)
            elapsed=time.perf_counter()-started
            for (i,g,path),record in zip(batch,output):
                if len(record.outputs)!=8:raise ValueError('Grupo incompleto')
                results=[]
                for item in sorted(record.outputs,key=lambda item:item.index):
                    if item.finish_reason not in ('stop','length'):raise ValueError('Parada no reconocida')
                    text=item.text;result=rewards(text,tasks[i]['numbers'],tasks[i]['target'])
                    ids=list(item.token_ids)
                    if ids and ids[-1] in eos:ids=ids[:-1]
                    results.append({'text':text,**result,'tokens_in':len(prompts[i]['prompt_token_ids']),
                                    'tokens_out':len(ids),'token_ids':ids,'sample_seed':group_seed(i,g)+item.index,'truncated':item.finish_reason=='length',
                                    'finish_reason':item.finish_reason,'stop_reason':item.stop_reason})
                save(path,{'task':tasks[i],'group':g,'samples':results,'shared_batch_seconds':elapsed,'batch_groups':len(batch)})
            for i in sorted({item[0] for item in batch}):
                if finalize(i):print('problema completo',i,flush=True)
            print('grupos completados',min(start+len(batch),len(pending)),'de',len(pending),flush=True)
    for i,task in enumerate(tasks):
        if not finalize(i):raise ValueError('Problema incompleto')
    print('Campaña íntegra:',len(tasks),'problemas ×',args.samples,'muestras',flush=True)

if __name__=='__main__':main()
