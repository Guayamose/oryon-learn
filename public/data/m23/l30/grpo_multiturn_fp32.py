"""GRPO de dos turnos con observación de calculadora y LoRA; CUDA local."""
import argparse
from contextlib import nullcontext
import hashlib
import json
import os
from pathlib import Path
import random
import time
import torch
from torch.nn import functional as F
from environment import episode,split_tasks
from masking import build_loss_mask
from multiturn_objective import advantages,loss
from sft_trajectories import SMALL_MODEL,SMALL_REV

def unpack(value): return value['input_ids'] if hasattr(value,'keys') else value

class TruncatedTurn(Exception):
    def __init__(self,messages,prefix,prefix_mask,generated):
        super().__init__('assistant turn reached the generation limit')
        self.messages,self.prefix,self.prefix_mask,self.generated=messages,prefix,prefix_mask,generated

def restore_actions(messages,serialized,actions,tokenizer):
    """Reinserta IDs muestreados; delimitadores posteriores a EOS son contexto."""
    closed,canonical_mask=build_loss_mask(messages,tokenizer)
    if serialized[:len(closed)]!=closed:
        raise ValueError('template prefix is not stable')
    ids=[];mask=[];i=0;action_index=0
    while i<len(closed):
        if not canonical_mask[i]:
            ids.append(closed[i]);mask.append(0);i+=1;continue
        end=i
        while end<len(closed) and canonical_mask[end]:end+=1
        span=closed[i:end]
        eos_positions=[j for j,token in enumerate(span) if token==tokenizer.eos_token_id]
        if not eos_positions or action_index>=len(actions):
            raise ValueError('assistant turn lacks a matching sampled action or EOS')
        cut=eos_positions[-1]+1;action=actions[action_index]
        if not action or action[-1]!=tokenizer.eos_token_id:
            raise ValueError('completed sampled action must end in EOS')
        ids.extend(action);mask.extend([1]*len(action))
        ids.extend(span[cut:]);mask.extend([0]*len(span[cut:]))
        action_index+=1;i=end
    if action_index!=len(actions):raise ValueError('extra sampled action')
    ids.extend(serialized[len(closed):]);mask.extend([0]*(len(serialized)-len(closed)))
    return ids,mask

def resume_history(lines,start_step):
    if start_step<1:raise ValueError('invalid checkpoint step')
    rows=[json.loads(line) for line in lines[:start_step]]
    if len(rows)!=start_step or any(row.get('step')!=i for i,row in enumerate(rows)):
        raise ValueError('checkpoint does not match rollout history')
    return rows

def validate_pause(stop, start_step, updates):
    if stop is not None and (stop % 8 or not start_step < stop < updates):
        raise ValueError('la pausa debe ser un checkpoint múltiplo de ocho entre inicio y final')

def rollout(model,tokenizer,task,seed,greedy=False):
    torch.manual_seed(seed);torch.cuda.manual_seed_all(seed)
    produced=[];sampled_logprobs=[]
    def agent(messages):
        rendered=list(unpack(tokenizer.apply_chat_template(messages,tokenize=True,add_generation_prompt=True)))
        prefix,prefix_mask=restore_actions(messages,rendered,produced,tokenizer)
        tensor=torch.tensor([prefix],device='cuda')
        with torch.inference_mode():
            output=model.generate(input_ids=tensor,attention_mask=torch.ones_like(tensor),
                max_new_tokens=96,do_sample=not greedy,temperature=None if greedy else 1.0,
                top_k=None if greedy else 0,top_p=None if greedy else 1.0,
                repetition_penalty=1.0,
                eos_token_id=tokenizer.eos_token_id,pad_token_id=tokenizer.eos_token_id,
                return_dict_in_generate=True,output_scores=True)
        generated=output.sequences[0,len(prefix):].tolist()
        if not generated:raise ValueError('empty generation')
        if not greedy:
            sampled_logprobs.extend(float(torch.log_softmax(score[0].float(),-1)[token])
                                    for score,token in zip(output.scores,generated))
        produced.append(generated)
        if generated[-1]!=tokenizer.eos_token_id:
            raise TruncatedTurn(messages,prefix,prefix_mask,generated)
        if any(x in tokenizer.all_special_ids for x in generated[:-1]):raise ValueError('internal special token')
        text=tokenizer.decode(generated[:-1],skip_special_tokens=False,clean_up_tokenization_spaces=False)
        return text
    try:
        trace=episode(task,agent)
        rendered=list(unpack(tokenizer.apply_chat_template(trace['messages'],tokenize=True,add_generation_prompt=False)))
        ids,mask=restore_actions(trace['messages'],rendered,produced,tokenizer)
    except TruncatedTurn as partial:
        ids=partial.prefix+partial.generated
        mask=partial.prefix_mask+[1]*len(partial.generated)
        trace={'messages':partial.messages,'reward':0,'tool_valid':None,'turns':len(produced),
               'truncated':True,'truncated_token_ids':partial.generated,
               'truncated_text':tokenizer.decode(partial.generated,skip_special_tokens=False,
                                                 clean_up_tokenization_spaces=False)}
    if sum(mask)!=sum(map(len,produced)):raise ValueError('mask and generated actions disagree')
    row={'task':task['id'],'ids':ids,'mask':mask,'trace':trace,'seed':seed,
         'sampled_logprobs':sampled_logprobs}
    if not greedy:
        with torch.no_grad():
            recomputed=token_logprobs(model,row)[torch.tensor(mask[1:],device='cuda',dtype=torch.bool)]
        expected=torch.tensor(sampled_logprobs,device='cuda')
        if recomputed.shape!=expected.shape or not torch.allclose(recomputed,expected,atol=2e-3,rtol=2e-3):
            print('logprob_mismatch',json.dumps({'task':task['id'],'seed':seed,'ids':ids,'mask':mask,
                'sampled_logprobs':expected.tolist(),'recomputed_logprobs':recomputed.tolist(),
                'max_abs_difference':float((recomputed-expected).abs().max())
                    if recomputed.shape==expected.shape and expected.numel() else None}),flush=True)
            raise ValueError('sampling distribution differs from recomputed policy')
    return row

def token_logprobs(model,row,reference=False):
    ids=torch.tensor([row['ids']],device='cuda')
    context=model.disable_adapter() if reference else nullcontext()
    with context:
        logits=model(input_ids=ids,attention_mask=torch.ones_like(ids),use_cache=False).logits[0,:-1].float()
        return logits.log_softmax(-1).gather(1,ids[0,1:,None]).squeeze(1)

def update(model,optimizer,group,clip=.2,beta=.01):
    reward=[r['trace']['reward'] for r in group];adv=advantages(reward).to('cuda')
    old=[];ref=[]
    with torch.no_grad():
        for row in group:
            old.append(token_logprobs(model,row).detach())
            ref.append(token_logprobs(model,row,reference=True).detach())
    width=max(len(x) for x in old)
    def pad(x):return F.pad(x,(0,width-len(x)))
    mask=torch.stack([pad(torch.tensor(row['mask'][1:],dtype=torch.float32,device='cuda')) for row in group])
    optimizer.zero_grad(set_to_none=True)
    new=torch.stack([pad(token_logprobs(model,row)) for row in group])
    total,policy,kl=loss(new,torch.stack([pad(x) for x in old]),torch.stack([pad(x) for x in ref]),mask,adv,clip,beta)
    if not bool(torch.isfinite(total)):raise ValueError('non-finite objective')
    total.backward();torch.nn.utils.clip_grad_norm_([p for p in model.parameters() if p.requires_grad],1.)
    optimizer.step()
    return {'reward_mean':sum(reward)/len(reward),'zero_variance':len(set(reward))==1,
            'loss':float(total.detach()),'policy':float(policy.detach()),'kl':float(kl.detach()),
            'mean_action_tokens':sum(sum(r['mask']) for r in group)/len(group)}

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--output',required=True)
    parser.add_argument('--updates',type=int,default=128);parser.add_argument('--group',type=int,default=4)
    parser.add_argument('--seed',type=int,default=3033)
    parser.add_argument('--resume',help='checkpoint propio; escribe continuación en un directorio nuevo')
    parser.add_argument('--stop-after-checkpoint',type=int,help='parada normal en checkpoint intermedio')
    args=parser.parse_args()
    if args.updates<1 or args.group<2:raise ValueError('invalid configuration')
    out=Path(args.output)
    if out.exists() and any(out.iterdir()):raise ValueError('output directory must be empty')
    if not torch.cuda.is_available():raise RuntimeError('CUDA required')
    torch.backends.cuda.matmul.allow_tf32=False;torch.backends.cudnn.allow_tf32=False
    print('precision FP32, TF32 disabled',flush=True)
    from transformers import AutoModelForCausalLM,AutoTokenizer
    from peft import LoraConfig,get_peft_model,PeftModel
    torch.manual_seed(args.seed);torch.cuda.manual_seed_all(args.seed);random.seed(args.seed)
    torch.cuda.reset_peak_memory_stats()
    tokenizer=AutoTokenizer.from_pretrained(SMALL_MODEL,revision=SMALL_REV,local_files_only=True)
    base=AutoModelForCausalLM.from_pretrained(SMALL_MODEL,revision=SMALL_REV,local_files_only=True,dtype=torch.float32).to('cuda')
    resume_path=Path(args.resume).resolve() if args.resume else None
    if resume_path:
        model=PeftModel.from_pretrained(base,resume_path,is_trainable=True).eval()
    else:
        model=get_peft_model(base,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.,bias='none',
            target_modules=['q_proj','k_proj','v_proj','o_proj'],task_type='CAUSAL_LM')).eval()
    optimizer=torch.optim.AdamW([p for p in model.parameters() if p.requires_grad],lr=1e-5)
    train,validation,test=split_tasks(seed=3030)
    start_step=0;prior=[]
    if resume_path:
        # Only load a checkpoint created by this experiment and trusted by the user.
        state=torch.load(resume_path/'training-state.pt',map_location='cpu',weights_only=False)
        if (state['model'],state['revision'],state['group'],state['seed'])!=(SMALL_MODEL,SMALL_REV,args.group,args.seed):
            raise ValueError('checkpoint configuration mismatch')
        start_step=state['step']
        if not 0<start_step<args.updates:raise ValueError('checkpoint step outside requested run')
        lines=(resume_path.parent/'rollouts.jsonl').read_text(encoding='utf8').splitlines()
        prior=resume_history(lines,start_step)
        optimizer.load_state_dict(state['optimizer']);torch.set_rng_state(state['cpu_rng'])
        torch.cuda.set_rng_state_all(state['cuda_rng']);random.setstate(state['python_rng'])
    validate_pause(args.stop_after_checkpoint,start_step,args.updates)
    out.mkdir(parents=True,exist_ok=True)
    with (out/'rollouts.jsonl').open('w',encoding='utf8') as stream:
        for row in prior:stream.write(json.dumps(row,ensure_ascii=False)+'\n')
        stream.flush()
        for step in range(start_step,args.updates):
            step_start=time.perf_counter()
            task=train[step%len(train)]
            group=[rollout(model,tokenizer,task,args.seed+step*args.group+i) for i in range(args.group)]
            metrics=update(model,optimizer,group)
            torch.cuda.synchronize()
            free,total=torch.cuda.mem_get_info()
            metrics.update(seconds=time.perf_counter()-step_start,
                           peak_allocated_bytes=torch.cuda.max_memory_allocated(),
                           peak_reserved_bytes=torch.cuda.max_memory_reserved(),
                           cuda_free_bytes=free,cuda_total_bytes=total,
                           truncated=sum(bool(r['trace'].get('truncated')) for r in group),
                           mean_turns=sum(r['trace']['turns'] for r in group)/len(group))
            stream.write(json.dumps({'step':step,'metrics':metrics,'group':group},ensure_ascii=False)+'\n')
            stream.flush();os.fsync(stream.fileno())
            print(step,metrics['reward_mean'],flush=True)
            if (step+1)%8==0:
                path=out/f'checkpoint-{step+1}';model.save_pretrained(path,safe_serialization=True)
                torch.save({'step':step+1,'model':SMALL_MODEL,'revision':SMALL_REV,'group':args.group,'seed':args.seed,
                            'optimizer':optimizer.state_dict(),
                            'cpu_rng':torch.get_rng_state(),'cuda_rng':torch.cuda.get_rng_state_all(),
                            'python_rng':random.getstate()},path/'training-state.pt')
                if step+1==args.stop_after_checkpoint:
                    record={'status':'paused_after_checkpoint','completed_updates':step+1,
                            'target_updates':args.updates,'checkpoint':path.name,
                            'rollouts_sha256':hashlib.sha256((out/'rollouts.jsonl').read_bytes()).hexdigest(),
                            'note':'checkpoint completo; continuar en un directorio nuevo con --resume'}
                    (out/'pause.json').write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf8')
                    print('pausa segura',json.dumps(record,ensure_ascii=False),flush=True)
                    return
    model.save_pretrained(out/'adapter',safe_serialization=True)
    report={'model':SMALL_MODEL,'revision':SMALL_REV,'updates':args.updates,'group':args.group,'seed':args.seed,
            'train_tasks':len(train),'validation_tasks':len(validation),'test_tasks':len(test),
            'generation':{'do_sample':True,'temperature':1.0,'top_k':0,'top_p':1.0,
                          'repetition_penalty':1.0,'max_new_tokens':96,'eos_token_id':tokenizer.eos_token_id},
            'dtype':'float32','tf32':False,'torch_version':torch.__version__,'gpu':torch.cuda.get_device_name(),
            'peak_allocated_bytes':torch.cuda.max_memory_allocated(),'peak_reserved_bytes':torch.cuda.max_memory_reserved(),
            'reserved_peak_within_8_gib':torch.cuda.max_memory_reserved()<=8*1024**3,
            'mask':'generated assistant tokens only, including EOS when emitted; observations excluded',
            'rollouts_sha256':hashlib.sha256((out/'rollouts.jsonl').read_bytes()).hexdigest(),
            'resumed_from':str(resume_path) if resume_path else None,
            'limitation':'reserved peak excludes CUDA context and non-Torch allocations; process memory must also be measured. '
                         'Resumption requires a trusted checkpoint; separate held-out evaluation and SFT comparison required'}
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':main()
