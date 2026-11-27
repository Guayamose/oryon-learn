"""Generación PRM por lotes de prefijos con vLLM; salida separada de HF.

Se requieren CUDA, vLLM y los auxiliares de m23-l05 en PYTHONPATH. Una
interrupción solo pierde el lote no guardado. El backend puede producir
resultados distintos a Transformers con la misma semilla.
"""
import argparse
import gzip
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
os.environ['VLLM_NO_USAGE_STATS']='1'
os.environ['DO_NOT_TRACK']='1'
os.environ['VLLM_WORKER_MULTIPROC_METHOD']='spawn'
os.environ['VLLM_USE_V2_MODEL_RUNNER']='0'
os.environ['VLLM_USE_FLASHINFER_SAMPLER']='0'
import torch
from transformers import AutoTokenizer,GenerationConfig
import answer_extract_v2 as extractor
import train_generate_fast as extractor_helper

REV='989aa7980e4cf806f80c7fef2b1adb7bc71aa306'
SOURCE_SHA='9b455bdf65e2766014d96ca0c1927040d36493f267f0b62f0e760bb925a4757b'

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--samples',required=True)
    ap.add_argument('--output',required=True);ap.add_argument('--problems',type=int,default=300)
    ap.add_argument('--batch-prefixes',type=int,default=4);ap.add_argument('--gpu-memory-utilization',type=float,default=.55)
    ap.add_argument('--max-active-sequences',type=int,default=None,help='Capacidad del motor; por defecto ocho veces el número de prefijos por lote')
    ap.add_argument('--max-model-length',type=int,default=4096)
    ap.add_argument('--kv-cache-mib',type=int,default=None,help='Reserva explícita de KV en MiB; vLLM ignora gpu_memory_utilization para esa reserva')
    ap.add_argument('--eager',action='store_true');args=ap.parse_args()
    base=Path(args.model_path)
    engine_capacity=args.max_active_sequences if args.max_active_sequences is not None else 8*args.batch_prefixes
    if base.name!=REV or not 1<=args.problems<=300 or args.batch_prefixes<1 or engine_capacity<8*args.batch_prefixes or args.max_model_length<257 or (args.kv_cache_mib is not None and args.kv_cache_mib<1):ap.error('Revisión, cantidad o memoria incorrecta')
    if not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    if digest(args.samples)!=SOURCE_SHA:raise ValueError('Corpus incompatible')
    from vllm import LLM,SamplingParams
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    files=['config.json','tokenizer.json','tokenizer_config.json','generation_config.json','model.safetensors']
    protocol={'model_revision':REV,'model_sha256':{name:digest(base/name) for name in files},
              'samples_sha256':digest(args.samples),'code_sha256':digest(__file__),
              'extractor_sha256':digest(extractor.__file__),'helper_sha256':digest(extractor_helper.__file__),
              'problems':args.problems,'rollouts':8,
              'max_new_tokens':256,'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,
              'seed_rule':'230000 + 100000*problem + 8*step; vLLM usa base+índice para cada una de 8 muestras','backend':'vllm',
              'batch_prefixes':args.batch_prefixes,'max_active_sequences':engine_capacity,'gpu_memory_utilization':args.gpu_memory_utilization,
              'max_model_length':args.max_model_length,'kv_cache_mib':args.kv_cache_mib,
              'eager':args.eager,'torch':torch.__version__,'vllm':importlib.metadata.version('vllm'),
              'gpu':torch.cuda.get_device_name()}
    meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo diferente')
    if not meta.exists():meta.write_text(json.dumps(protocol,ensure_ascii=False,indent=2),encoding='utf8')
    with gzip.open(args.samples,'rt',encoding='utf8') as f:rows=[json.loads(line) for line in f if line.strip()]
    rows=sorted((r for r in rows if r['problem']<args.problems and r['sample']==0),key=lambda r:r['problem'])
    if [r['problem'] for r in rows]!=list(range(args.problems)):raise ValueError('Problemas originales incompletos')
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    generation=GenerationConfig.from_pretrained(base,local_files_only=True);eos=generation.eos_token_id
    eos=sorted(eos if isinstance(eos,list) else [eos])
    pending=[]
    for row in rows:
        lines=[line for line in row['text'].splitlines() if line.strip()]
        for step in range(len(lines)):
            target=out/f"p{row['problem']:04d}-s{step:04d}.json";prefix='\n'.join(lines[:step+1])
            if target.exists():
                saved=json.loads(target.read_text(encoding='utf8'))
                if saved['prefix']!=prefix or len(saved['continuations'])!=8:raise ValueError('Prefijo incompatible')
                continue
            question='Solve step by step. '+row['question']+'\nGive the final numerical answer on its own line as #### followed by the number.'
            rendered=tok.apply_chat_template([{'role':'user','content':question},{'role':'assistant','content':prefix}],tokenize=False,continue_final_message=True)
            ids=tok(rendered,add_special_tokens=False)['input_ids']
            if len(ids)+256>args.max_model_length:raise ValueError('El prefijo excede la ventana del motor')
            pending.append((row,step,prefix,target,{'prompt_token_ids':ids}))
    if not pending:print('Todos los prefijos ya estaban guardados');return
    kv_args={'kv_cache_memory_bytes':args.kv_cache_mib*1024*1024} if args.kv_cache_mib is not None else {}
    llm=LLM(model=str(base),tokenizer=str(base),dtype='bfloat16',max_model_len=args.max_model_length,
            gpu_memory_utilization=args.gpu_memory_utilization,max_num_seqs=engine_capacity,
            enforce_eager=args.eager,enable_prefix_caching=True,seed=2026,**kv_args)
    for start in range(0,len(pending),args.batch_prefixes):
        batch=pending[start:start+args.batch_prefixes]
        params=[SamplingParams(n=8,temperature=.8,top_p=.9,top_k=-1,repetition_penalty=1.1,
                  max_tokens=256,seed=230000+100000*row['problem']+8*step,stop_token_ids=eos)
                for row,step,_,_,_ in batch]
        outputs=llm.generate([item[4] for item in batch],params,use_tqdm=False)
        for (row,step,prefix,target,_),output in zip(batch,outputs):
            continuations=[]
            for completion in output.outputs:
                if completion.finish_reason not in ('stop','length'):raise ValueError('Motivo de parada desconocido')
                truncated=completion.finish_reason=='length';text=completion.text
                answer=extractor.extract(prefix+text,truncated=truncated)
                continuations.append({'text':text,'answer':answer,'truncated':truncated,
                                      'correct':None if answer is None else int(answer==row['reference'])})
            if len(continuations)!=8:raise ValueError('Grupo incompleto')
            record={'problem':row['problem'],'step':step,'question':row['question'],
                    'reference':row['reference'],'prefix':prefix,'continuations':continuations}
            tmp=target.with_suffix('.tmp');tmp.write_text(json.dumps(record,ensure_ascii=False),encoding='utf8');os.replace(tmp,target)
        print('prefijos completados',min(start+len(batch),len(pending)),'de',len(pending),flush=True)

if __name__=='__main__':main()
