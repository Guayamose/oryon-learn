"""STaR sobre el mismo Countdown que GRPO: tres rondas y ocho muestras."""
import argparse
import json
from pathlib import Path
import random
import time
import torch
from transformers import AutoTokenizer
import star_local as star
from countdown import make_tasks,question,rewards

def sample(model,tok,task,seed,n=8,rational=False):
    text=question(task)
    if rational:
        text+=' A known correct expression is '+task['witness']+'. Explain it and provide it in the requested format.'
    encoded=tok.apply_chat_template([{'role':'user','content':text}],add_generation_prompt=True,
                                    tokenize=True,return_tensors='pt',return_dict=True).to('cuda')
    ids=encoded['input_ids'].repeat(n,1);mask=encoded['attention_mask'].repeat(n,1)
    torch.manual_seed(seed);torch.cuda.synchronize();start=time.perf_counter()
    with torch.inference_mode():
        output=model.generate(input_ids=ids,attention_mask=mask,do_sample=True,temperature=.8,top_p=.9,
                              top_k=0,repetition_penalty=1.1,max_new_tokens=256,pad_token_id=tok.eos_token_id)
    torch.cuda.synchronize();elapsed=time.perf_counter()-start
    eos=model.generation_config.eos_token_id
    eos_ids=set(eos if isinstance(eos,list) else [eos]) | {tok.eos_token_id}
    result=[]
    for sequence in output:
        tokens=sequence[ids.shape[1]:].tolist()
        end=next((i for i,x in enumerate(tokens) if x in eos_ids),None)
        if end is not None:tokens=tokens[:end+1]
        text=tok.decode(tokens,skip_special_tokens=True)
        result.append({'text':text,**rewards(text,task['numbers'],task['target']),
                       'tokens_in':int(encoded['attention_mask'].sum()),'tokens_out':len(tokens),
                       'truncated':end is None and len(tokens)>=256})
    return result,elapsed

def generate(model,tok,tasks,folder,round_id,split):
    for i,task in enumerate(tasks):
        seed=3100000+round_id*10000+i+(500000 if split=='test' else 0)
        file=folder/f'{split}-{round_id}-{i:04d}.json'
        if file.exists():
            row=json.loads(file.read_text(encoding='utf8'))
            expected_rational_seed=seed+4000000 if row['rationalizations'] else None
            if row['task']!=task or len(row['samples'])!=8 or row.get('batch_seed')!=seed or row.get('rationalization_seed')!=expected_rational_seed:raise ValueError('Archivo reanudado incompatible')
            continue
        group,elapsed=sample(model,tok,task,seed)
        rational=[];rat_seconds=0.
        if split=='train' and not any(x['correct'] for x in group):
            rational,rat_seconds=sample(model,tok,task,seed+4000000,n=1,rational=True)
        star.save_json(file,{'task':task,'samples':group,'rationalizations':rational,
                             'batch_seed':seed,'rationalization_seed':seed+4000000 if rational else None,
                             'seconds':elapsed,'rationalization_seconds':rat_seconds})
        if i%20==0:print(split,'ronda',round_id,'problema',i,'de',len(tasks),flush=True)

def examples(folder,round_id,tasks):
    result=[]
    for i,task in enumerate(tasks):
        row=json.loads((folder/f'train-{round_id}-{i:04d}.json').read_text(encoding='utf8'))
        seen=set()
        for s in row['samples']+row['rationalizations']:
            key=' '.join(s['text'].lower().split())
            if not s['correct'] or key in seen:continue
            seen.add(key);result.append({'problem':i,'question':question(task),'text':s['text']})
            if len(seen)==2:break
    return result

def summarize(folder,round_id,tasks):
    rows=[json.loads((folder/f'test-{round_id}-{i:04d}.json').read_text(encoding='utf8')) for i in range(len(tasks))]
    correct=[sum(x['correct'] for x in r['samples']) for r in rows]
    result={}
    for name,values in [('pass1',[n/8 for n in correct]),('pass8',[int(n>0) for n in correct])]:
        rng=random.Random(73)
        boot=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(2000))
        result[name]={'mean':sum(values)/len(values),'bootstrap_95':[boot[49],boot[1949]]}
    result['format_rate']=sum(x['format'] for r in rows for x in r['samples'])/(8*len(rows))
    result['mean_length']=sum(x['tokens_out'] for r in rows for x in r['samples'])/(8*len(rows))
    star.save_json(folder/f'summary-{round_id}.json',result)
    print('evaluación',round_id,json.dumps(result),flush=True)

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--train-count',type=int,default=300);ap.add_argument('--test-count',type=int,default=200)
    args=ap.parse_args();base=Path(args.model_path)
    if base.name!=star.REV or not 1<=args.train_count<=300 or not 1<=args.test_count<=200:
        ap.error('Revisión o número de problemas incorrecto')
    if not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    # La división completa se fija primero; los modos de comprobación toman prefijos de ella.
    full_train,full_test=make_tasks(300,200)
    train_tasks=full_train[:args.train_count];test_tasks=full_test[:args.test_count]
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    protocol={'revision':star.REV,'model_sha256':star.digest(base/'model.safetensors'),
              'countdown_sha256':star.digest(Path(__file__).with_name('countdown.py')),
              'training_code_sha256':star.digest(Path(__file__).with_name('star_local.py')),
              'code_sha256':star.digest(__file__),'train_count':args.train_count,'test_count':args.test_count,
              'rounds':3,'samples_per_problem':8,'rationalization_attempts':1,'examples_per_problem':2,
              'seed_rule':'3100000 + round*10000 + problem + test*500000; rationalization +4000000',
              'temperature':.8,'top_p':.9,'top_k':0,'repetition_penalty':1.1,'max_new_tokens':256}
    manifest=out/'protocol.json'
    if manifest.exists() and json.loads(manifest.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo diferente')
    if not manifest.exists():star.save_json(manifest,protocol)
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token
    for round_id in range(4):
        adapter=out/f'adapter-{round_id}' if round_id else None
        if adapter:
            meta=json.loads((adapter/'completed.json').read_text(encoding='utf8'))
            if star.digest(adapter/'adapter_model.safetensors')!=meta['adapter_sha256']:raise ValueError('Adaptador alterado')
        tok.padding_side='left';model=star.load_model(base,adapter)
        generate(model,tok,test_tasks,out,round_id,'test');summarize(out,round_id,test_tasks)
        if round_id<3:generate(model,tok,train_tasks,out,round_id,'train')
        del model;torch.cuda.empty_cache()
        if round_id<3:
            training=examples(out,round_id,train_tasks);star.save_json(out/f'training-{round_id}.json',training)
            next_adapter=out/f'adapter-{round_id+1}'
            if not (next_adapter/'completed.json').exists():
                star.train(base,tok,training,next_adapter,seed=42+round_id,format_prompt=lambda text:text)

if __name__=='__main__':main()
