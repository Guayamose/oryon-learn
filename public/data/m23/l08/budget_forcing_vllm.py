"""MATH-500, cinco condiciones por lotes vLLM y checkpoints por problema.

Es un backend distinto del runner Transformers: conserva escala y condiciones,
pero sus muestras y semillas de segmentos no se afirman idénticas.
"""
import argparse
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import time

os.environ.setdefault('VLLM_NO_USAGE_STATS','1')
os.environ.setdefault('DO_NOT_TRACK','1')
os.environ.setdefault('VLLM_WORKER_MULTIPROC_METHOD','spawn')
os.environ.setdefault('VLLM_USE_V2_MODEL_RUNNER','0')
os.environ.setdefault('VLLM_USE_FLASHINFER_SAMPLER','0')
from transformers import AutoTokenizer,GenerationConfig
from math_eval import grade

MODEL_REV='ad9f0ae0864d7fbcd1cd905e3c6c5b069cc8b562'
DATA_REV='6e4ed1a2a79af7d8630a6b768ec859cb5af4d3be'
DATA_SHA='35dc41080a3680858b27fa7e0533d2d547825316fc5dafe5d316f4ccc5a06132'
CONDITIONS={'cap256':(256,0),'cap512':(512,0),'cap1024':(1024,0),
            'wait1':(1024,1),'wait2':(1024,2)}

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def accept_thought(item,completion,tok,close,eos_ids,insert,segment,waits,cap):
    tokens=list(completion.token_ids)
    closed=completion.stop_reason==close[0] or bool(tokens and tokens[-1]==close[0])
    if tokens and (tokens[-1]==close[0] or tokens[-1] in eos_ids):tokens.pop()
    item['thought'].extend(tokens);item['parts'].append(tok.decode(tokens,skip_special_tokens=True));item['ids'].extend(tokens)
    if not closed:
        item['forced']=True
        return False
    if segment<waits:
        item['ids'].extend(insert);item['parts'].append(tok.decode(insert,skip_special_tokens=True))
        item['waits']+=1;item['inserted']+=len(insert)
        if len(item['thought'])<cap:return True
        item['forced']=True
    return False

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--model-path',required=True);ap.add_argument('--data',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--count',type=int,default=200);ap.add_argument('--answer-tokens',type=int,default=256)
    ap.add_argument('--batch',type=int,default=4);ap.add_argument('--kv-cache-mib',type=int,default=384)
    ap.add_argument('--gpu-memory-utilization',type=float,default=.55);ap.add_argument('--eager',action='store_true')
    ap.add_argument('--verify-first',action='store_true',help='Procesa primero el problema 0 en las cinco condiciones y espera revisión local sin descargar el modelo')
    args=ap.parse_args();model=Path(args.model_path);data=Path(args.data);out=Path(args.output)
    if model.name!=MODEL_REV or digest(data)!=DATA_SHA or not 1<=args.count<=200 or args.batch<1 or args.answer_tokens<1 or args.kv_cache_mib<1:
        ap.error('Modelo, datos o parámetros incompatibles')
    rows=[json.loads(s) for s in data.read_text(encoding='utf8').splitlines() if s.strip()][:args.count]
    if len(rows)!=args.count:raise ValueError('Datos insuficientes')
    tok=AutoTokenizer.from_pretrained(model,local_files_only=True)
    close=tok.encode('</think>',add_special_tokens=False)
    if len(close)!=1:raise ValueError('Este backend requiere cierre de pensamiento de un token')
    insert=tok.encode('\nWait, let me check the reasoning carefully.\n',add_special_tokens=False)
    eos=GenerationConfig.from_pretrained(model,local_files_only=True).eos_token_id
    eos_ids=set(eos if isinstance(eos,list) else [eos])|{tok.eos_token_id}
    protocol={'model_revision':MODEL_REV,'model_sha256':digest(model/'model.safetensors'),
              'data_revision':DATA_REV,'data_sha256':DATA_SHA,'split':'test','rows':[0,args.count-1],
              'conditions':{k:list(v) for k,v in CONDITIONS.items()},'answer_tokens':args.answer_tokens,
              'temperature':.6,'top_p':.95,'top_k':-1,'repetition_penalty':1.,
              'seed_rule':'880000 + problem + 10000000*segment; answer uses segment 9',
              'seed_pairing':'La misma semilla de problema y segmento se reutiliza entre condiciones como acoplamiento pareado; no garantiza igualdad de secuencias.',
              'backend':'vllm','batch':args.batch,'kv_cache_mib':args.kv_cache_mib,
              'gpu_memory_utilization':args.gpu_memory_utilization,'max_model_length':2048,'eager':args.eager,'verify_first':args.verify_first,
              'math_verify':importlib.metadata.version('math-verify'),'vllm':importlib.metadata.version('vllm'),
              'code_sha256':digest(__file__),'grader_sha256':digest(Path(__file__).with_name('math_eval.py')),
              'timing':'segundos de lote divididos entre solicitudes; no latencia individual'}
    out.mkdir(parents=True,exist_ok=True);meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo diferente')
    if not meta.exists():meta.write_text(json.dumps(protocol,indent=2,ensure_ascii=False),encoding='utf8')
    from vllm import LLM,SamplingParams
    llm=LLM(model=str(model),tokenizer=str(model),dtype='bfloat16',max_model_len=2048,
            max_num_seqs=args.batch,kv_cache_memory_bytes=args.kv_cache_mib*1024*1024,
            gpu_memory_utilization=args.gpu_memory_utilization,enforce_eager=args.eager,seed=2026)
    def run(items,params):
        start=time.perf_counter()
        result=llm.generate([{'prompt_token_ids':item['ids']} for item in items],params,use_tqdm=False)
        elapsed=(time.perf_counter()-start)/len(items)
        for item in items:item['elapsed']+=elapsed
        if len(result)!=len(items):raise ValueError('Lote incompleto')
        return [output.outputs[0] for output in result]
    def batches():
        if args.verify_first:
            for name,condition in CONDITIONS.items():yield name,condition,[0]
            yield None,(0,0),None
        for name,condition in CONDITIONS.items():
            for start in range(1 if args.verify_first else 0,args.count,args.batch):
                yield name,condition,list(range(start,min(start+args.batch,args.count)))
    for name,(cap,waits),indices in batches():
        # Mantiene el mismo motor vivo mientras se revisa la primera tarea real.
        if indices is None:
            print('Primera tarea terminada; revisar sus cinco archivos y memoria antes de continuar.',flush=True)
            if input('Escriba continuar para proseguir con el mismo motor: ').strip()!='continuar':
                raise RuntimeError('Revisión interrumpida; filas ya guardadas')
            continue
        pending=[]
        for i in indices:
            path=out/f'{i:03d}-{name}.json'
            if path.exists():
                saved=json.loads(path.read_text(encoding='utf8'))
                if saved['problem']!=i or saved['condition']!=name:raise ValueError('Fila previa incompatible')
                continue
            row=rows[i];prompt='Solve the problem carefully. Give the final answer in a LaTeX box.\n'+row['problem']
            ids=tok.apply_chat_template([{'role':'user','content':prompt}],add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids']
            if len(ids)+cap+len(insert)*waits+len(close)+args.answer_tokens>2048:raise ValueError('Contexto insuficiente')
            pending.append({'problem':i,'row':row,'path':path,'ids':list(ids),'input_tokens':len(ids),
                            'thought':[],'parts':[],'waits':0,'inserted':0,'forced':False,'elapsed':0.,'segments':[]})
        if not pending:continue
        active=pending[:]
        for segment in range(waits+1):
            if not active:break
            params=[SamplingParams(temperature=.6,top_p=.95,top_k=-1,repetition_penalty=1.,
                    max_tokens=cap-len(item['thought']),stop_token_ids=close,
                    seed=880000+item['problem']+10000000*segment) for item in active]
            outputs=run(active,params);next_active=[]
            for item,completion in zip(active,outputs):
                item['segments'].append({'finish_reason':completion.finish_reason,'stop_reason':completion.stop_reason,
                                         'generated_tokens':len(completion.token_ids)})
                if accept_thought(item,completion,tok,close,eos_ids,insert,segment,waits,cap):next_active.append(item)
            active=next_active
        for item in pending:item['ids'].extend(close)
        params=[SamplingParams(temperature=.6,top_p=.95,top_k=-1,repetition_penalty=1.,max_tokens=args.answer_tokens,
                               seed=880000+item['problem']+90000000) for item in pending]
        for item,completion in zip(pending,run(pending,params)):
            answer_ids=list(completion.token_ids);answer=tok.decode(answer_ids,skip_special_tokens=True);row=item['row']
            record={'problem':item['problem'],'unique_id':row['unique_id'],'subject':row['subject'],'level':row['level'],
                    'condition':name,'gold':row['answer'],'thought':''.join(item['parts']),'answer':answer,
                    'correct':grade(row['answer'],answer),'input_tokens':item['input_tokens'],
                    'thought_tokens':len(item['thought']),'answer_tokens':len(answer_ids),
                    'injected_waits':item['waits'],'injected_tokens':item['inserted'],'closing_tokens':len(close),
                    'forced_close':item['forced'],'elapsed_seconds':item['elapsed'],'segment_outcomes':item['segments'],
                    'answer_finish_reason':completion.finish_reason}
            tmp=item['path'].with_suffix('.tmp');tmp.write_text(json.dumps(record,ensure_ascii=False),encoding='utf8');os.replace(tmp,item['path'])
        print(name,'hasta',max(indices)+1,'de',args.count,flush=True)

if __name__=='__main__':main()
