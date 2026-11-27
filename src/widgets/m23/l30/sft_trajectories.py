"""LoRA de trayectorias exitosas; requiere CUDA y evaluación separada."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import time
import torch
from masking import build_loss_mask
from collect_trajectories import MODEL as TEACHER, REV as TEACHER_REV, WEIGHTS_SHA256, validate_rows
from environment import split_tasks

MODEL='Qwen/Qwen2.5-1.5B-Instruct'
REV='989aa7980e4cf806f80c7fef2b1adb7bc71aa306'
SMALL_MODEL='Qwen/Qwen2.5-0.5B-Instruct'
SMALL_REV='7ae557604adf67be50417f59c2c2f167def9a775'

def selected_rows(path):
    lines=Path(path).read_text(encoding='utf8').splitlines()
    if not lines or 'metadata' not in json.loads(lines[0]):raise ValueError('missing metadata')
    metadata=json.loads(lines[0])['metadata']
    if (metadata.get('model'),metadata.get('revision'))!=(TEACHER,TEACHER_REV):
        raise ValueError('teacher model or revision mismatch')
    if metadata.get('protocol')!=4 or metadata.get('expected_model_sha256')!=WEIGHTS_SHA256:
        raise ValueError('teacher protocol or expected weight hashes mismatch')
    rows=[json.loads(line) for line in lines[1:]]
    ids=set()
    for row in rows:
        key=row['task']['id']
        if key in ids:raise ValueError('duplicate task or split leakage')
        ids.add(key)
    sizes=metadata.get('split_sizes')
    if not isinstance(sizes,list) or len(sizes)!=3 or any(sum(r['split']==s for r in rows)!=n for s,n in zip(('train','validation','test'),sizes)):
        raise ValueError('trajectory collection is incomplete')
    validate_rows(rows,split_tasks(*sizes,seed=metadata['seed']))
    # A length-limited response can happen to contain valid JSON but has no
    # observed end-of-turn token; do not fabricate that token for SFT.
    return [r for r in rows if r['split']=='train' and r['trace']['reward']==1
            and all(u.get('finish_reason')!='length' for u in r['usage'])]

def encode_row(row,tokenizer):
    messages=row['trace']['messages']
    ids,mask=build_loss_mask(messages,tokenizer)
    if not any(mask) or len(ids)>2048:raise ValueError('invalid mask or oversized trajectory')
    labels=[token if active else -100 for token,active in zip(ids,mask)]
    return ids,labels

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--input',required=True);parser.add_argument('--output',required=True)
    parser.add_argument('--epochs',type=int,default=2);parser.add_argument('--seed',type=int,default=3031)
    parser.add_argument('--model-size',choices=('1.5b','0.5b'),default='1.5b')
    parser.add_argument('--resume',help='checkpoint propio de una época completa; escribe en otro directorio')
    args=parser.parse_args()
    if args.epochs<1:raise ValueError('epochs must be positive')
    model_id,revision=(MODEL,REV) if args.model_size=='1.5b' else (SMALL_MODEL,SMALL_REV)
    out=Path(args.output)
    if out.exists() and any(out.iterdir()):raise ValueError('output directory must be empty')
    rows=selected_rows(args.input)
    metadata=json.loads(Path(args.input).read_text(encoding='utf8').splitlines()[0])['metadata']
    digest=hashlib.sha256(Path(args.input).read_bytes()).hexdigest()
    if metadata.get('split_sizes')!=[512,64,64]:raise ValueError('full collection required')
    if not rows:raise ValueError('no successful training trajectories')
    if not torch.cuda.is_available():raise RuntimeError('CUDA required for this configuration')
    from peft import LoraConfig,get_peft_model,PeftModel
    from transformers import AutoModelForCausalLM,AutoTokenizer
    torch.manual_seed(args.seed);random.seed(args.seed);torch.cuda.manual_seed_all(args.seed)
    torch.cuda.reset_peak_memory_stats()
    tokenizer=AutoTokenizer.from_pretrained(model_id,revision=revision,local_files_only=True)
    base=AutoModelForCausalLM.from_pretrained(model_id,revision=revision,local_files_only=True,
                                             dtype=torch.bfloat16).to('cuda')
    resume=Path(args.resume).resolve() if args.resume else None
    model=(PeftModel.from_pretrained(base,resume,is_trainable=True) if resume else
           get_peft_model(base,LoraConfig(r=8,lora_alpha=16,lora_dropout=.05,bias='none',
            target_modules=['q_proj','k_proj','v_proj','o_proj'],task_type='CAUSAL_LM')))
    params=[p for p in model.parameters() if p.requires_grad]
    optimizer=torch.optim.AdamW(params,lr=2e-4)
    encoded=[encode_row(row,tokenizer) for row in rows]; history=[];start_epoch=0
    if resume:
        # Solo se cargan checkpoints propios y de confianza: contiene estados de Python y PyTorch.
        state=torch.load(resume/'training-state.pt',map_location='cpu',weights_only=False)
        if (state['model'],state['revision'],state['input_sha256'],state['seed'])!=(model_id,revision,digest,args.seed):
            raise ValueError('checkpoint configuration mismatch')
        start_epoch=state['epoch'];history=state['history']
        if not 0<start_epoch<args.epochs or len(history)!=start_epoch:
            raise ValueError('checkpoint epoch outside requested run')
        optimizer.load_state_dict(state['optimizer'])
        torch.set_rng_state(state['cpu_rng']);torch.cuda.set_rng_state_all(state['cuda_rng']);random.setstate(state['python_rng'])
    out.mkdir(parents=True,exist_ok=True)
    for epoch in range(start_epoch,args.epochs):
        order=list(range(len(encoded)));random.Random(args.seed+epoch).shuffle(order)
        model.train();losses=[]
        for position,index in enumerate(order):
            if epoch==start_epoch and position==0:
                torch.cuda.synchronize()
                first_start=time.perf_counter()
            ids,labels=encoded[index]
            x=torch.tensor([ids],device='cuda');target=torch.tensor([labels],device='cuda')
            optimizer.zero_grad(set_to_none=True)
            loss=model(input_ids=x,attention_mask=torch.ones_like(x),labels=target,use_cache=False).loss
            if not bool(torch.isfinite(loss)):raise ValueError('non-finite loss')
            loss.backward();torch.nn.utils.clip_grad_norm_(params,1.);optimizer.step()
            losses.append(float(loss.detach()))
            if epoch==start_epoch and position==0:
                torch.cuda.synchronize();free,total=torch.cuda.mem_get_info()
                profile={'epoch':epoch+1,'tokens':len(ids),'supervised_tokens':sum(v!=-100 for v in labels),
                         'loss':losses[-1],'seconds':time.perf_counter()-first_start,
                         'peak_allocated_bytes':torch.cuda.max_memory_allocated(),
                         'peak_reserved_bytes':torch.cuda.max_memory_reserved(),
                         'cuda_free_bytes':free,'cuda_total_bytes':total}
                (out/'first-step-profile.json').write_text(json.dumps(profile,indent=2),encoding='utf8')
                print('primer paso SFT',json.dumps(profile),flush=True)
        history.append({'epoch':epoch+1,'examples':len(order),'mean_loss':sum(losses)/len(losses)})
        checkpoint=out/f'checkpoint-{epoch+1}'
        model.save_pretrained(checkpoint,safe_serialization=True)
        torch.save({'epoch':epoch+1,'history':history,'model':model_id,'revision':revision,
                    'input_sha256':digest,'seed':args.seed,'optimizer':optimizer.state_dict(),
                    'cpu_rng':torch.get_rng_state(),'cuda_rng':torch.cuda.get_rng_state_all(),
                    'python_rng':random.getstate()},checkpoint/'training-state.pt')
        print('epoch',epoch+1,'loss',history[-1]['mean_loss'],flush=True)
    model.save_pretrained(out,safe_serialization=True)
    report={'model':model_id,'revision':revision,'input_sha256':digest,'seed':args.seed,
            'training_successes':len(rows),'history':history,'lora':{'r':8,'alpha':16,'dropout':.05},
            'torch_version':torch.__version__,'gpu':torch.cuda.get_device_name(),
            'peak_allocated_bytes':torch.cuda.max_memory_allocated(),'peak_reserved_bytes':torch.cuda.max_memory_reserved(),
            'resumed_from':str(resume) if resume else None,
            'loss_mask':'assistant tokens including end marker; tool/user/system excluded',
            'limitation':'requires separate held-out task evaluation; no claim of improvement'}
    (out/'report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')

if __name__=='__main__':main()
