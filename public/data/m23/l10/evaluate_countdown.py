"""Evaluación pareada de base y adaptador GRPO con hasta 256 muestras por problema."""
import argparse
import json
import math
from pathlib import Path
import random
import torch
from transformers import AutoTokenizer
import star_local as star
import star_countdown
import countdown
from star_countdown import sample
from countdown import make_tasks

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--adapter');ap.add_argument('--count',type=int,default=200);ap.add_argument('--samples',type=int,default=16)
    args=ap.parse_args();base=Path(args.model_path)
    if base.name!=star.REV or not 1<=args.count<=200 or args.samples<8 or args.samples%8:
        ap.error('Revisión, número de problemas o muestras inválidos')
    _,tasks=make_tasks(300,200);tasks=tasks[:args.count]
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    adapter_hash=star.digest(Path(args.adapter)/'adapter_model.safetensors') if args.adapter else None
    protocol={'revision':star.REV,'model_sha256':star.digest(base/'model.safetensors'),
              'adapter_sha256':adapter_hash,'count':args.count,'samples':args.samples,
              'temperature':.8,'top_p':.9,'top_k':0,'repetition_penalty':1.1,
              'max_tokens':256,'seed_rule':'4100000 + problem*1000 + batch',
              'code_sha256':star.digest(__file__),
              'countdown_sha256':star.digest(countdown.__file__),
              'sampling_sha256':star.digest(star_countdown.__file__),
              'model_helper_sha256':star.digest(star.__file__),'torch':torch.__version__}
    meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo distinto')
    if not meta.exists():star.save_json(meta,protocol)
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token;tok.padding_side='left'
    model=star.load_model(base,args.adapter)
    for i,task in enumerate(tasks):
        file=out/f'test-{i:04d}.json'
        if file.exists():
            row=json.loads(file.read_text(encoding='utf8'))
            if row['task']!=task or len(row['samples'])!=args.samples:raise ValueError('Salida previa incompatible')
            continue
        results=[];seconds=0.
        for batch in range(args.samples//8):
            group,elapsed=sample(model,tok,task,4100000+i*1000+batch)
            results.extend(group);seconds+=elapsed
        star.save_json(file,{'task':task,'samples':results,'seconds':seconds})
        if i%10==0:print('problema',i,'de',len(tasks),flush=True)
    rows=[json.loads((out/f'test-{i:04d}.json').read_text(encoding='utf8')) for i in range(len(tasks))]
    counts=[sum(s['correct'] for s in row['samples']) for row in rows]
    ks=[k for k in (1,2,4,8,16,32,64,128,256) if k<=args.samples]
    result={}
    for k in ks:
        vals=[1-(math.comb(args.samples-c,k)/math.comb(args.samples,k) if args.samples-c>=k else 0) for c in counts]
        rng=random.Random(73)
        boots=sorted(sum(rng.choice(vals) for _ in vals)/len(vals) for _ in range(2000))
        result[str(k)]={'mean':sum(vals)/len(vals),'bootstrap_95':[boots[49],boots[1949]]}
    result['format_rate']=sum(s['format'] for row in rows for s in row['samples'])/(len(rows)*args.samples)
    result['mean_tokens']=sum(s['tokens_out'] for row in rows for s in row['samples'])/(len(rows)*args.samples)
    star.save_json(out/'summary.json',result)
    print(json.dumps(result,ensure_ascii=False,indent=2),flush=True)
    del model;torch.cuda.empty_cache()

if __name__=='__main__':main()
