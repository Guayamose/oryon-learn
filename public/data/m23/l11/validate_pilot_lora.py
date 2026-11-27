"""Smoke del adaptador de dos pasos: solo infraestructura, nunca campaña final."""
import argparse,json,os,time
from pathlib import Path
os.environ['VLLM_NO_USAGE_STATS']='1';os.environ['DO_NOT_TRACK']='1'
os.environ['VLLM_WORKER_MULTIPROC_METHOD']='spawn';os.environ['VLLM_USE_V2_MODEL_RUNNER']='0'
os.environ['VLLM_USE_FLASHINFER_SAMPLER']='0'
from countdown import make_tasks,question
from evaluate_countdown_vllm import REV,digest,save

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--adapter',required=True)
    ap.add_argument('--output',required=True);ap.add_argument('--kv-cache-mib',type=int,default=128);args=ap.parse_args()
    base=Path(args.model_path);adapter=Path(args.adapter)
    meta=json.loads((adapter.parent/'completed.json').read_text(encoding='utf8'))
    protocol=json.loads((adapter.parent/'protocol.json').read_text(encoding='utf8'))
    if base.name!=REV or adapter.name!='final' or meta.get('steps')!=2 or protocol.get('steps')!=2 or protocol.get('train_count')!=8:
        raise ValueError('Se requiere exclusivamente el piloto de dos pasos')
    if protocol.get('revision')!=REV or protocol.get('model_sha256')!=digest(base/'model.safetensors') or meta.get('adapter_sha256')!=digest(adapter/'adapter_model.safetensors'):
        raise ValueError('Modelo o adaptador incompatibles')
    import torch
    from transformers import AutoTokenizer,GenerationConfig
    from vllm import LLM,SamplingParams
    from vllm.lora.request import LoRARequest
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    eos=GenerationConfig.from_pretrained(base,local_files_only=True).eos_token_id
    eos=sorted(set(eos if isinstance(eos,list) else [eos])|{tok.eos_token_id})
    tasks,_=make_tasks(300,200);prompt=tok.apply_chat_template([{'role':'user','content':question(tasks[0])}],add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids']
    llm=LLM(model=str(base),tokenizer=str(base),dtype='bfloat16',max_model_len=512,max_num_seqs=8,
            kv_cache_memory_bytes=args.kv_cache_mib*1024**2,enforce_eager=True,enable_lora=True,max_lora_rank=8,seed=2026)
    settings=SamplingParams(n=8,temperature=.8,top_p=.9,top_k=-1,repetition_penalty=1.1,max_tokens=16,seed=4100000,stop_token_ids=eos,logprobs=5)
    request=LoRARequest('piloto-2-pasos',1,str(adapter));records={}
    for name,lora in [('base',None),('piloto',request)]:
        start=time.perf_counter();output=llm.generate([{'prompt_token_ids':prompt}],settings,lora_request=lora,use_tqdm=False)[0]
        if len(output.outputs)!=8:raise ValueError('Grupo incompleto')
        records[name]={'seconds':time.perf_counter()-start,'tokens':[list(c.token_ids) for c in output.outputs],
                       'first_top':[{'id':int(k),'logprob':float(v.logprob)} for k,v in output.outputs[0].logprobs[0].items()]}
    result={'scope':'smoke de infraestructura, adaptador de solo 2 pasos','model_sha256':protocol['model_sha256'],
            'adapter_sha256':meta['adapter_sha256'],'prompt_ids':prompt,'records':records}
    save(Path(args.output),result);print(json.dumps(result,ensure_ascii=False,indent=2),flush=True)

if __name__=='__main__':main()
