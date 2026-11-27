"""Muestreo batched y reanudable de GSM8K con Qwen 0.5B o 1.5B en vLLM.

El tiempo de cada lote se conserva íntegro; no se infiere la latencia de un
subconjunto de muestras. No mezcla datos de HF y vLLM.
"""
import argparse
import gzip
import hashlib
import importlib.metadata
import json
import math
import os
from pathlib import Path
import sys
import time

os.environ.setdefault('VLLM_NO_USAGE_STATS','1')
os.environ.setdefault('DO_NOT_TRACK','1')
os.environ.setdefault('VLLM_WORKER_MULTIPROC_METHOD','spawn')
os.environ.setdefault('VLLM_USE_V2_MODEL_RUNNER','0')
os.environ.setdefault('VLLM_USE_FLASHINFER_SAMPLER','0')
sys.path.insert(0,str(Path(__file__).resolve().parent.parent/'l05'))
import answer_extract_v2 as extractor
from safetensors import safe_open
from transformers import AutoTokenizer

REVISIONS={'7ae557604adf67be50417f59c2c2f167def9a775','989aa7980e4cf806f80c7fef2b1adb7bc71aa306'}
def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()
def save(path,payload):
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(payload,ensure_ascii=False),encoding='utf8')
    os.replace(tmp,path)
def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--model-path',required=True);ap.add_argument('--samples',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--count',type=int,default=200);ap.add_argument('--n',type=int,default=16)
    ap.add_argument('--batch',type=int,default=8);ap.add_argument('--kv-cache-mib',type=int,default=512)
    ap.add_argument('--gpu-memory-utilization',type=float,default=.55);ap.add_argument('--eager',action='store_true')
    ap.add_argument('--verify-capacity',action='store_true',help='Pausa tras inicializar el motor y antes de generar para revisar capacidad KV real')
    args=ap.parse_args();base=Path(args.model_path);questions=Path(args.samples);out=Path(args.output)
    if base.name not in REVISIONS or not 1<=args.count<=200 or args.n<1 or args.batch<1 or args.kv_cache_mib<1:
        ap.error('Revisión o parámetros incorrectos')
    with gzip.open(questions,'rt',encoding='utf8') as f:old=[json.loads(line) for line in f if line.strip()]
    rows=sorted((r for r in old if r['problema']<args.count and r['muestra']==0),key=lambda r:r['problema'])
    if [r['problema'] for r in rows]!=list(range(args.count)):raise ValueError('Preguntas incompletas')
    with safe_open(base/'model.safetensors',framework='pt',device='cpu') as f:
        params=sum(math.prod(f.get_slice(key).get_shape()) for key in f.keys())
    meta={'revision':base.name,'weights_sha256':digest(base/'model.safetensors'),
          'config_sha256':{name:digest(base/name) for name in ('config.json','tokenizer.json','tokenizer_config.json','generation_config.json')},
          'questions_sha256':digest(questions),'extractor_sha256':digest(extractor.__file__),'code_sha256':digest(__file__),
          'count':args.count,'n':args.n,'seed_rule':'630000 + 1000*problem + sample',
          'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,'max_tokens':256,
          'backend':'vllm','vllm':importlib.metadata.version('vllm'),'batch':args.batch,
          'kv_cache_mib':args.kv_cache_mib,'gpu_memory_utilization':args.gpu_memory_utilization,
          'context':1024,'dtype':'bfloat16','eager':args.eager,'verify_capacity':args.verify_capacity,
          'seconds_definition':'Tiempo de pared íntegro de cada lote; no se interpola ni prorratea a subconjuntos.',
          'note':'FLOPs lógicos estimados con 2N por token; no incluyen atención ni coste de extracción.'}
    out.mkdir(parents=True,exist_ok=True);manifest=out/'protocol.json'
    if manifest.exists() and json.loads(manifest.read_text(encoding='utf8'))!=meta:raise ValueError('Protocolo diferente')
    if not manifest.exists():save(manifest,meta)
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    from vllm import LLM,SamplingParams
    llm=LLM(model=str(base),tokenizer=str(base),dtype='bfloat16',max_model_len=1024,
            max_num_seqs=args.batch,kv_cache_memory_bytes=args.kv_cache_mib*1024*1024,
            gpu_memory_utilization=args.gpu_memory_utilization,enforce_eager=args.eager,seed=2026)
    if args.verify_capacity:
        print('Motor inicializado; revisar capacidad KV y margen antes de generar.',flush=True)
        if input('Escriba continuar para generar con este motor: ').strip()!='continuar':
            raise RuntimeError('Revisión interrumpida; no se ha generado ningún problema nuevo')
    for row in rows:
        i=row['problema'];file=out/f'problem-{i:04d}.json'
        if file.exists():
            saved=json.loads(file.read_text(encoding='utf8'))
            if saved['problem']!=i or saved['question']!=row['pregunta'] or len(saved['samples'])!=args.n:
                raise ValueError('Checkpoint incompatible')
            continue
        prompt='Solve step by step. '+row['pregunta']+'\nGive the final numerical answer on its own line as #### followed by the number.'
        ids=tok.apply_chat_template([{'role':'user','content':prompt}],add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids']
        if len(ids)+256>1024:raise ValueError(f'Contexto insuficiente para el problema {i}')
        generated=[]
        for start in range(0,args.n,args.batch):
            numbers=list(range(start,min(start+args.batch,args.n)))
            sampling=[SamplingParams(temperature=.8,top_p=.9,top_k=-1,repetition_penalty=1.1,max_tokens=256,
                                     seed=630000+1000*i+j) for j in numbers]
            before=time.perf_counter()
            result=llm.generate([{'prompt_token_ids':ids} for _ in numbers],sampling,use_tqdm=False)
            seconds=time.perf_counter()-before
            if len(result)!=len(numbers):raise ValueError('Lote incompleto')
            for item in result:
                completion=item.outputs[0];tokens=list(completion.token_ids)
                truncated=completion.finish_reason=='length';text=tok.decode(tokens,skip_special_tokens=True)
                answer=extractor.extract(text,truncated=truncated)
                generated.append({'text':text,'answer':answer,'correct':None if answer is None else int(answer==row['referencia']),
                                  'input_tokens':len(ids),'output_tokens':len(tokens),'truncated':truncated,'seconds':None,
                                  'batch_index':start//args.batch,'batch_size':len(numbers),'batch_wall_seconds':seconds})
        save(file,{'problem':i,'question':row['pregunta'],'reference':row['referencia'],'parameters':params,'samples':generated})
        print('problema',i,'muestras',len(generated),flush=True)

if __name__=='__main__':main()
