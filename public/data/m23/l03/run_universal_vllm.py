"""Motor separado para selector universal; conservar entradas completas."""
import os
os.environ['VLLM_NO_USAGE_STATS']='1'
os.environ['DO_NOT_TRACK']='1'
os.environ['VLLM_WORKER_MULTIPROC_METHOD']='spawn'
os.environ['VLLM_USE_V2_MODEL_RUNNER']='0'
os.environ['VLLM_USE_FLASHINFER_SAMPLER']='0'
import argparse,sys
from pathlib import Path
import universal_vllm as selector

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--model-path',required=True)
    ap.add_argument('--samples',required=True)
    ap.add_argument('--output',required=True)
    ap.add_argument('--problems',type=int,default=200)
    ap.add_argument('--batch-problems',type=int,default=4)
    ap.add_argument('--eager',action='store_true')
    args=ap.parse_args()
    if Path(args.model_path).name!=selector.REV:ap.error('Snapshot de otra revisión')
    import torch,transformers,vllm
    from transformers import AutoTokenizer,GenerationConfig
    from vllm import LLM,SamplingParams
    if not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    source=Path(args.model_path)
    names=['config.json','generation_config.json','tokenizer_config.json','tokenizer.json','merges.txt','vocab.json','model.safetensors']
    hashes={name:selector.digest(source/name) for name in names}
    tok=AutoTokenizer.from_pretrained(source,local_files_only=True)
    eos=GenerationConfig.from_pretrained(source,local_files_only=True).eos_token_id
    eos=sorted(eos if isinstance(eos,list) else [eos])
    protocol={'model_sha256':hashes,'runner_sha256':selector.digest(__file__),
              'torch':torch.__version__,'transformers':transformers.__version__,'vllm':vllm.__version__,
              'cuda_version':torch.version.cuda,'gpu':torch.cuda.get_device_name(),
              'compute_capability':list(torch.cuda.get_device_capability()),
              'dtype':'bfloat16','max_model_len':17408,'max_num_seqs':8,'max_num_batched_tokens':2048,
              'gpu_memory_utilization':.55,'enable_chunked_prefill':True,'enable_prefix_caching':True,
              'enforce_eager':args.eager,'async_scheduling':False,'engine_seed':2026,
              'vllm_use_flashinfer_sampler':'0','vllm_use_v2_model_runner':'0'}
    llm=LLM(model=str(source),tokenizer=str(source),dtype='bfloat16',max_model_len=17408,
            gpu_memory_utilization=.55,max_num_seqs=8,max_num_batched_tokens=2048,
            enable_chunked_prefill=True,enable_prefix_caching=True,enforce_eager=args.eager,
            seed=2026,async_scheduling=False)
    selector.run(llm,tok,SamplingParams,eos,args.samples,args.output,protocol,
                 problems=args.problems,batch_problems=args.batch_problems)

if __name__=='__main__':main()
