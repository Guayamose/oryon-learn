"""Compara decodificación voraz HF CPU vs vLLM GPU con el mismo snapshot.

No reemplaza la campaña estocástica. Si se pasa --adapter, comprueba la
versión GRPO final; discrepancias de precisión numérica deben investigarse.
"""
import argparse,json,os,time
from pathlib import Path
os.environ['VLLM_NO_USAGE_STATS']='1';os.environ['DO_NOT_TRACK']='1'
os.environ['VLLM_WORKER_MULTIPROC_METHOD']='spawn';os.environ['VLLM_USE_V2_MODEL_RUNNER']='0'
os.environ['VLLM_USE_FLASHINFER_SAMPLER']='0'
import torch
from transformers import AutoTokenizer,AutoModelForCausalLM,GenerationConfig
from countdown import make_tasks,question
from evaluate_countdown_vllm import REV,digest,save

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--adapter');ap.add_argument('--gpu-memory-utilization',type=float,default=.30);ap.add_argument('--kv-cache-mib',type=int,default=128)
    ap.add_argument('--repetition-penalty',type=float,default=1.)
    ap.add_argument('--hf-only',action='store_true');ap.add_argument('--hf-reference');ap.add_argument('--hf-device',choices=('cpu','cuda'),default='cpu');args=ap.parse_args()
    base=Path(args.model_path)
    if base.name!=REV:raise ValueError('Snapshot incorrecto')
    adapter=Path(args.adapter) if args.adapter else None
    if adapter:
        meta=json.loads((adapter.parent/'completed.json').read_text(encoding='utf8'))
        protocol=json.loads((adapter.parent/'protocol.json').read_text(encoding='utf8'))
        if adapter.name!='final' or meta.get('steps')!=900 or protocol.get('steps')!=900 or protocol.get('train_count')!=300 or protocol.get('revision')!=REV or protocol.get('model_sha256')!=digest(base/'model.safetensors') or digest(adapter/'adapter_model.safetensors')!=meta['adapter_sha256']:
            raise ValueError('Adaptador alterado o campaña incompleta')
    torch.set_num_threads(1)
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    eos=GenerationConfig.from_pretrained(base,local_files_only=True).eos_token_id
    eos=set(eos if isinstance(eos,list) else [eos])|{tok.eos_token_id}
    tasks,_=make_tasks(300,200);tasks=tasks[:2]
    prompts=[tok.apply_chat_template([{'role':'user','content':question(t)}],add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids'] for t in tasks]
    identity={'model_sha256':digest(base/'model.safetensors'),'adapter_sha256':digest(adapter/'adapter_model.safetensors') if adapter else None,
              'prompts':prompts,'repetition_penalty':args.repetition_penalty,'top_p':1.,'top_k':'disabled','eos':sorted(eos)}
    if args.hf_reference:
        reference=json.loads(Path(args.hf_reference).read_text(encoding='utf8'))
        if any(reference[k]!=v for k,v in identity.items()):raise ValueError('Referencia HF de otra política o prompts')
        expected=reference['tokens'];hf_scores=reference['top_scores'];hf_raw=reference['raw_logits']
    else:
        model=AutoModelForCausalLM.from_pretrained(base,dtype=torch.bfloat16,local_files_only=True,attn_implementation='sdpa').to(args.hf_device).eval()
        if adapter:
            from peft import PeftModel
            model=PeftModel.from_pretrained(model,adapter).eval()
        expected=[];hf_scores=[];hf_raw=[]
        with torch.inference_mode():
            for ids in prompts:
                x=torch.tensor([ids],device=args.hf_device);out=model.generate(x,attention_mask=torch.ones_like(x),do_sample=False,
                    repetition_penalty=args.repetition_penalty,top_p=1.,top_k=0,max_new_tokens=32,pad_token_id=tok.eos_token_id,eos_token_id=sorted(eos),
                    return_dict_in_generate=True,output_scores=True,output_logits=True)
                tokens=out.sequences[0,len(ids):].tolist();trace=[]
                for score in out.scores:
                    logits=score[0].float();values,indices=logits.topk(5);prob=logits.softmax(-1)
                    trace.append({'ids':indices.tolist(),'logits':values.tolist(),'probabilities':prob[indices].tolist(),
                                  'margin':float(values[0]-values[1])})
                if tokens and tokens[-1] in eos:tokens=tokens[:-1]
                rawtrace=[]
                for score in out.logits:
                    logits=score[0].float();values,indices=logits.topk(5);prob=logits.softmax(-1)
                    rawtrace.append({'ids':indices.tolist(),'logits':values.tolist(),'probabilities':prob[indices].tolist(),
                                     'margin':float(values[0]-values[1])})
                expected.append(tokens);hf_scores.append(trace);hf_raw.append(rawtrace)
        del model
        if args.hf_device=='cuda':torch.cuda.empty_cache()
    if args.hf_only:
        save(Path(args.output),{**identity,'tokens':expected,'top_scores':hf_scores,'raw_logits':hf_raw,'hf_device':args.hf_device,'hf_attention':'sdpa'});print('Referencia HF guardada en',args.hf_device,flush=True);return
    from vllm import LLM,SamplingParams
    from vllm.lora.request import LoRARequest
    llm=LLM(model=str(base),tokenizer=str(base),dtype='bfloat16',max_model_len=512,
            gpu_memory_utilization=args.gpu_memory_utilization,max_num_seqs=2,enforce_eager=True,
            kv_cache_memory_bytes=args.kv_cache_mib*1024**2,enable_lora=bool(adapter),max_lora_rank=8,seed=2026)
    lora=LoRARequest('grpo',1,str(adapter)) if adapter else None
    started=time.perf_counter()
    output=llm.generate([{'prompt_token_ids':ids} for ids in prompts],
        SamplingParams(temperature=0,top_p=1.,top_k=-1,repetition_penalty=args.repetition_penalty,max_tokens=32,stop_token_ids=sorted(eos),logprobs=5),
        lora_request=lora,use_tqdm=False)
    elapsed=time.perf_counter()-started
    rows=[]
    for i,(want,item) in enumerate(zip(expected,output)):
        got=list(item.outputs[0].token_ids)
        if got and got[-1] in eos:got=got[:-1]
        mismatch=next((j for j,(a,b) in enumerate(zip(want,got)) if a!=b),None)
        position=mismatch if mismatch is not None else min(len(want),len(got))-1
        logs=item.outputs[0].logprobs[position] if position>=0 else None
        vllm_top=sorted(({'id':int(k),'logprob':float(v.logprob),'rank':v.rank} for k,v in (logs or {}).items()),key=lambda x:x['logprob'],reverse=True)
        rows.append({'problem':i,'numbers':tasks[i]['numbers'],'target':tasks[i]['target'],'hf':want,'vllm':got,'first_mismatch':mismatch,'exact':want==got,
                     'hf_processed_top_at_comparison':hf_scores[i][position] if position>=0 else None,
                     'hf_raw_top_at_comparison':hf_raw[i][position] if position>=0 else None,'vllm_processed_logprobs_at_comparison':vllm_top})
    report={'model_sha256':identity['model_sha256'],'adapter_sha256':identity['adapter_sha256'],
            'test':'greedy BF16 HF frente a vLLM GPU','hf_device':reference.get('hf_device','cpu') if args.hf_reference else args.hf_device,'hf_attention':'sdpa',
            'generation_seconds':elapsed,'generated_tokens':sum(len(x['vllm']) for x in rows),'rows':rows}
    save(Path(args.output),report);print(json.dumps(report,indent=2),flush=True)
    if not all(row['exact'] for row in rows):raise ValueError('Discrepancia voraz: investigar antes de campaña')

if __name__=='__main__':main()
