"""Evalúa 1.5B base y su adaptador sobre las mismas tareas reservadas."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import torch
from environment import episode,split_tasks
from sft_trajectories import MODEL,REV,SMALL_MODEL,SMALL_REV
from collect_trajectories import validate_rows

def evaluate(rows,generate):
    output=[]
    for row in rows:
        cost=[]
        def policy(messages):
            text,usage=generate(messages);cost.append(usage);return text
        trace=episode(row['task'],policy)
        # Match the GRPO convention: a response that reaches the limit without
        # EOS is a failed episode even if its visible prefix parses as JSON.
        if any(u.get('end_reason')=='length' for u in cost):
            trace['environment_reward']=trace['reward']
            trace['reward']=0
            trace['truncated']=True
        output.append({'task':row['task'],'trace':trace,'usage':cost})
    return output

def compare(base,adapted,draws=2000,seed=3032):
    if len(base)!=len(adapted) or not base:raise ValueError('unpaired results')
    if any(a['task']!=b['task'] for a,b in zip(base,adapted)):raise ValueError('different tasks')
    differences=[b['trace']['reward']-a['trace']['reward'] for a,b in zip(base,adapted)]
    randomizer=random.Random(seed);bootstrap=sorted(sum(randomizer.choice(differences) for _ in differences)/len(differences) for _ in range(draws))
    return {'n':len(base),'first_success':sum(r['trace']['reward'] for r in base)/len(base),
            'second_success':sum(r['trace']['reward'] for r in adapted)/len(adapted),
            'both_success':sum(a['trace']['reward']==1 and b['trace']['reward']==1 for a,b in zip(base,adapted)),
            'only_first_success':sum(a['trace']['reward']==1 and b['trace']['reward']==0 for a,b in zip(base,adapted)),
            'only_second_success':sum(a['trace']['reward']==0 and b['trace']['reward']==1 for a,b in zip(base,adapted)),
            'neither_success':sum(a['trace']['reward']==0 and b['trace']['reward']==0 for a,b in zip(base,adapted)),
            'difference':sum(differences)/len(differences),
            'paired_bootstrap_95':[bootstrap[int(.025*draws)],bootstrap[min(draws-1,int(.975*draws))]]}

def main():
    p=argparse.ArgumentParser();p.add_argument('--input',required=True);p.add_argument('--adapter',required=True);p.add_argument('--output',required=True)
    p.add_argument('--model-size',choices=('1.5b','0.5b'),default='1.5b')
    p.add_argument('--kind',choices=('sft','grpo'),default='sft')
    args=p.parse_args()
    model_id,revision=(MODEL,REV) if args.model_size=='1.5b' else (SMALL_MODEL,SMALL_REV)
    output=Path(args.output)
    if output.exists():raise ValueError('output already exists')
    report_path=Path(args.adapter)/'report.json' if args.kind=='sft' else Path(args.adapter).parent/'report.json'
    report=json.loads(report_path.read_text(encoding='utf8'))
    digest=hashlib.sha256(Path(args.input).read_bytes()).hexdigest()
    if (report.get('model'),report.get('revision'))!=(model_id,revision):raise ValueError('adapter model mismatch')
    if args.kind=='sft' and report.get('input_sha256')!=digest:raise ValueError('trajectory collection mismatch')
    if args.kind=='grpo' and args.model_size!='0.5b':raise ValueError('GRPO adapter requires 0.5b')
    lines=Path(args.input).read_text(encoding='utf8').splitlines();meta=json.loads(lines[0])['metadata']
    rows=[json.loads(x) for x in lines[1:]]
    validate_rows(rows,split_tasks(*meta['split_sizes'],seed=meta['seed']))
    if len(rows)!=sum(meta['split_sizes']):raise ValueError('collection incomplete')
    if len({r['task']['id'] for r in rows})!=len(rows):raise ValueError('duplicate tasks or split leakage')
    rows=[r for r in rows if r['split']=='test']
    if len(rows)!=meta['split_sizes'][2]:raise ValueError('invalid test split')
    if args.kind=='grpo':
        test=split_tasks(*meta['split_sizes'],seed=meta['seed'])[2]
        if [r['task']['id'] for r in rows]!=[t['id'] for t in test]:raise ValueError('GRPO test tasks differ')
    if not torch.cuda.is_available():raise RuntimeError('CUDA required for this configuration')
    from peft import PeftModel
    from transformers import AutoModelForCausalLM,AutoTokenizer
    tokenizer=AutoTokenizer.from_pretrained(model_id,revision=revision,local_files_only=True)
    model=AutoModelForCausalLM.from_pretrained(model_id,revision=revision,local_files_only=True,dtype=torch.bfloat16).to('cuda').eval()
    def generate(messages):
        ids=tokenizer.apply_chat_template(messages,tokenize=True,add_generation_prompt=True,return_tensors='pt')
        if hasattr(ids,'keys'):ids=ids['input_ids']
        ids=ids.to('cuda')
        with torch.inference_mode():output=model.generate(input_ids=ids,attention_mask=torch.ones_like(ids),max_new_tokens=96,do_sample=False,
            repetition_penalty=1.0,eos_token_id=tokenizer.eos_token_id,pad_token_id=tokenizer.eos_token_id)
        result=output[0,ids.shape[1]:]
        stopped=bool(len(result) and int(result[-1])==tokenizer.eos_token_id)
        return tokenizer.decode(result,skip_special_tokens=True).strip(),{
            'prompt_tokens':ids.shape[1],'completion_tokens':len(result),
            'end_reason':'eos' if stopped else 'length'}
    base=evaluate(rows,generate)
    model=PeftModel.from_pretrained(model,args.adapter).eval()
    adapted=evaluate(rows,generate)
    result={'model':model_id,'revision':revision,'kind':args.kind,'adapter':str(Path(args.adapter).resolve()),
            'collection_sha256':digest,
            'generation':{'do_sample':False,'max_new_tokens':96,'repetition_penalty':1.0,
                          'eos_token_id':tokenizer.eos_token_id},
            'summary':compare(base,adapted),'base':base,'adapted':adapted}
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(result['summary'],ensure_ascii=False))

if __name__=='__main__':main()
