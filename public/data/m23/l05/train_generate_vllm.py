"""Campaña vLLM separada de Transformers; no atribuye igualdad bit a bit.

Guarda este fichero junto a train_generate_fast.py, que aporta el validador de
checkpoints. Ejecuta primero un smoke en otra ruta; no mezcla ambos backends.
"""
import os
os.environ['VLLM_NO_USAGE_STATS']='1'
os.environ['DO_NOT_TRACK']='1'
os.environ['VLLM_WORKER_MULTIPROC_METHOD']='spawn'
os.environ['VLLM_USE_V2_MODEL_RUNNER']='0'
os.environ['VLLM_USE_FLASHINFER_SAMPLER']='0'

import argparse, hashlib, json
from pathlib import Path
import train_generate_fast as common

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--batch-problems',type=int,default=16)
    ap.add_argument('--problems',type=int,default=2000)
    ap.add_argument('--model-path',required=True)
    ap.add_argument('--records',required=True)
    ap.add_argument('--output',default='.reports/codex/m23-l05/orm_train_vllm.jsonl')
    ap.add_argument('--eager',action='store_true')
    args=ap.parse_args()
    if Path(args.model_path).name!=common.REV: ap.error('Snapshot de otra revisión')
    if args.problems!=2000 and args.output=='.reports/codex/m23-l05/orm_train_vllm.jsonl':
        ap.error('El smoke usa una ruta distinta')
    if args.problems<1 or args.problems>2000 or args.batch_problems<1 or args.problems%args.batch_problems:
        ap.error('El número de problemas debe ser divisible por el lote')
    import torch, transformers, vllm
    from transformers import AutoTokenizer, GenerationConfig
    from vllm import LLM, SamplingParams
    if not torch.cuda.is_available(): raise RuntimeError('Se requiere CUDA')
    data=json.loads(Path(args.records).read_text(encoding='utf8'))
    if len(data)<args.problems: raise ValueError('Faltan problemas de entrenamiento')
    canonical=json.dumps(data[:args.problems],ensure_ascii=False,separators=(',',':')).encode('utf8')
    if args.problems==2000 and hashlib.sha256(canonical).hexdigest()!=common.TRAIN_2000_SHA256:
        raise ValueError('Los 2000 problemas no coinciden con la revisión fijada')
    source=Path(args.model_path)
    files=['config.json','generation_config.json','tokenizer_config.json','tokenizer.json','merges.txt','vocab.json','model.safetensors']
    hashes={name:common.digest(source/name) for name in files}
    eos=GenerationConfig.from_pretrained(source,local_files_only=True).eos_token_id
    eos=sorted(eos if isinstance(eos,list) else [eos])
    protocol={'model':common.MODEL,'revision':common.REV,'dataset_revision':common.DATA_REV,'split':'train',
              'problems':args.problems,'samples_per_problem':16,'batch_problems':args.batch_problems,
              'backend':'vllm','dtype':'bfloat16','seed_rule':'150000+16*indice_problema; hija=semilla+indice_muestra',
              'temperature':.8,'top_p':.9,'top_k':0,'repetition_penalty':1.1,'max_new_tokens':256,
              'eos_token_ids':eos,'engine_seed':2026,'enable_prefix_caching':True,
              'max_model_len':1024,'max_num_seqs':128,'max_num_batched_tokens':2048,
              'vllm_use_flashinfer_sampler':'0','vllm_use_v2_model_runner':'0',
              'gpu_memory_utilization':.55,'enforce_eager':args.eager,'async_scheduling':False,
              'torch':torch.__version__,'transformers':transformers.__version__,'vllm':vllm.__version__,
              'cuda_version':torch.version.cuda,'gpu':torch.cuda.get_device_name(),
              'compute_capability':list(torch.cuda.get_device_capability()),
              'code_sha256':common.digest(__file__),'helper_sha256':common.digest(common.__file__),
              'data_sha256':hashlib.sha256(canonical).hexdigest(),'model_and_tokenizer_sha256':hashes}
    path=Path(args.output);meta=path.with_suffix(path.suffix+'.protocol.json');parts=path.with_suffix(path.suffix+'.parts')
    if (path.exists() or parts.exists()) and not meta.exists(): raise ValueError('Archivo previo sin manifiesto')
    if meta.exists():
        if json.loads(meta.read_text(encoding='utf8'))!=protocol: raise ValueError('Protocolo distinto; usa otra ruta')
    else: common.atomic_write(meta,json.dumps(protocol,ensure_ascii=False,indent=2).encode('utf8'))
    parts.mkdir(exist_ok=True)
    old=[]
    for file in sorted(parts.glob('problem-*.json')):
        suffix=file.stem.removeprefix('problem-')
        if len(suffix)!=4 or not suffix.isdigit() or not 0<=int(suffix)<args.problems:
            raise ValueError('Checkpoint inesperado: '+file.name)
        i=int(suffix); rows=json.loads(file.read_text(encoding='utf8'))
        common.check_problem(i,rows,data,args.batch_problems,seed_per_problem=True);old.extend(rows)
    by_key={(r['problem'],r['sample']):r for r in old};done=set(by_key)
    if len(done)!=len(old): raise ValueError('Duplicados en los checkpoints')
    if path.exists() and len(done)!=args.problems*16: raise ValueError('Resultado final sin checkpoints completos')
    if len(done)==args.problems*16:
        common.assemble(path,by_key,args.problems);return
    tok=AutoTokenizer.from_pretrained(source,local_files_only=True)
    llm=LLM(model=str(source),tokenizer=str(source),dtype='bfloat16',max_model_len=1024,
            gpu_memory_utilization=.55,max_num_seqs=128,max_num_batched_tokens=2048,
            enforce_eager=args.eager,seed=2026,enable_prefix_caching=True,async_scheduling=False)
    for start in range(0,args.problems,args.batch_problems):
        ids=range(start,start+args.batch_problems)
        expected={(i,j) for i in ids for j in range(16)}
        if expected<=done: continue
        prompts=[];params=[]
        for i in ids:
            msg='Solve step by step. '+data[i]['question']+'\nGive the final numerical answer on its own line as #### followed by the number.'
            prompt=tok.apply_chat_template([{'role':'user','content':msg}],tokenize=False,add_generation_prompt=True)
            token_ids=tok(prompt,add_special_tokens=False)['input_ids']
            if len(token_ids)+256>1024: raise ValueError('Contexto fuera del presupuesto')
            prompts.append({'prompt_token_ids':token_ids})
            params.append(SamplingParams(n=16,seed=150000+16*i,temperature=.8,top_p=.9,top_k=0,
                                         repetition_penalty=1.1,max_tokens=256,stop_token_ids=eos))
        outputs=llm.generate(prompts,params,use_tqdm=False)
        if len(outputs)!=args.batch_problems: raise ValueError('Faltan solicitudes')
        records=[]
        for offset,result in enumerate(outputs):
            i=start+offset
            if list(result.prompt_token_ids)!=prompts[offset]['prompt_token_ids']:
                raise ValueError('Los tokens de entrada cambiaron')
            if sorted(o.index for o in result.outputs)!=list(range(16)): raise ValueError('Faltan muestras')
            for output in result.outputs:
                if output.finish_reason not in ('stop','length'): raise ValueError('Parada inesperada')
                text=output.text;answer=common.extract(text);reference=common.extract(data[i]['answer'])
                if reference is None: raise ValueError('Referencia no extraída')
                records.append({'problem':i,'sample':output.index,'question':data[i]['question'],'text':text,
                                'reference':reference,'answer':answer,'label':None if answer is None else int(answer==reference),
                                'tokens_entrada':len(result.prompt_token_ids),'tokens_salida':len(output.token_ids),
                                'truncated':output.finish_reason=='length','batch_start':start,'seed':150000+16*i})
        for record in records:
            key=(record['problem'],record['sample'])
            if key in by_key and by_key[key]!=record: raise ValueError('Lote parcial divergente; no se modifica')
        for i in ids:
            group=sorted((r for r in records if r['problem']==i),key=lambda r:r['sample'])
            if all((i,r['sample']) in done for r in group): continue
            common.check_problem(i,group,data,args.batch_problems,seed_per_problem=True)
            common.atomic_write(parts/f'problem-{i:04}.json',json.dumps(group,ensure_ascii=False).encode('utf8'))
            for r in group:
                key=(i,r['sample']);by_key[key]=r;done.add(key)
        print('problemas',start+args.batch_problems,'de',args.problems,flush=True)
    common.assemble(path,by_key,args.problems)

if __name__=='__main__': main()
