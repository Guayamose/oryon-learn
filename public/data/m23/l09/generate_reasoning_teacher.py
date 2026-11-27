"""Trazas de DeepSeek-R1-Distill-Qwen-1.5B para comparación con STaR."""
import argparse
import gzip
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import time
import torch
from transformers import AutoModelForCausalLM,AutoTokenizer
import answer_extract_v2 as extractor
import train_generate_fast as extractor_helper

REV='ad9f0ae0864d7fbcd1cd905e3c6c5b069cc8b562'

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--train-records',required=True)
    ap.add_argument('--output',required=True);ap.add_argument('--count',type=int,default=300)
    ap.add_argument('--samples',type=int,default=8);ap.add_argument('--max-tokens',type=int,default=1024)
    args=ap.parse_args();base=Path(args.model_path)
    if base.name!=REV or not 1<=args.count<=300 or args.samples<1:ap.error('Revisión o cantidad inválida')
    if not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    records=json.loads(Path(args.train_records).read_text(encoding='utf8'))[:args.count]
    if len(records)!=args.count:raise ValueError('Faltan datos')
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    protocol={'model_revision':REV,'model_sha256':digest(base/'model.safetensors'),
        'data_sha256':digest(args.train_records),'code_sha256':digest(__file__),'extractor_sha256':digest(extractor.__file__),
        'extractor_helper_sha256':digest(extractor_helper.__file__),
        'config_sha256':{name:digest(base/name) for name in ('config.json','tokenizer.json','tokenizer_config.json','generation_config.json')},
        'count':args.count,'samples':args.samples,'max_tokens':args.max_tokens,
        'temperature':.6,'top_p':.95,'top_k':0,'seed_rule':'5100000 + problem*1000 + sample',
        'torch':torch.__version__,'transformers':importlib.metadata.version('transformers'),
        'gpu':torch.cuda.get_device_name()}
    meta=out/'protocol.json'
    if meta.exists() and json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo diferente')
    if not meta.exists():meta.write_text(json.dumps(protocol,ensure_ascii=False,indent=2),encoding='utf8')
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token
    model=AutoModelForCausalLM.from_pretrained(base,dtype=torch.bfloat16,local_files_only=True).to('cuda').eval()
    eos=model.generation_config.eos_token_id;eos_ids=set(eos if isinstance(eos,list) else [eos]) | {tok.eos_token_id}
    for i,row in enumerate(records):
        file=out/f'problem-{i:04d}.json';ref=extractor.extract(row['answer'])
        if ref is None:raise ValueError('Referencia no extraída')
        if file.exists():
            previous=json.loads(file.read_text(encoding='utf8'))
            if len(previous)!=args.samples or any(x['question']!=row['question'] or x['reference']!=ref for x in previous):raise ValueError('Registro incompatible')
            continue
        prompt='Solve step by step. '+row['question']+'\nGive the final numerical answer on its own line as #### followed by the number.'
        enc=tok.apply_chat_template([{'role':'user','content':prompt}],add_generation_prompt=True,tokenize=True,return_tensors='pt',return_dict=True).to('cuda')
        generated=[]
        for sample in range(args.samples):
            torch.manual_seed(5100000+i*1000+sample);torch.cuda.synchronize();start=time.perf_counter()
            with torch.inference_mode():
                output=model.generate(**enc,do_sample=True,temperature=.6,top_p=.95,top_k=0,
                                      max_new_tokens=args.max_tokens,pad_token_id=tok.eos_token_id)
            torch.cuda.synchronize();elapsed=time.perf_counter()-start
            tokens=output[0,enc['input_ids'].shape[1]:].tolist();end=next((j for j,x in enumerate(tokens) if x in eos_ids),None)
            if end is not None:tokens=tokens[:end+1]
            # La plantilla del profesor suministra la apertura del pensamiento.
            # Se reconstruye la salida completa que se usará para supervisión.
            text='<think>\n'+tok.decode(tokens,skip_special_tokens=True);truncated=end is None and len(tokens)>=args.max_tokens
            answer=extractor.extract(text,truncated=truncated)
            generated.append({'problem':i,'sample':sample,'question':row['question'],'reference':ref,
                              'text':text,'answer':answer,'truncated':truncated,
                              'tokens_in':int(enc['attention_mask'].sum()),'tokens_out':len(tokens),'seconds':elapsed})
        tmp=file.with_suffix('.tmp');tmp.write_text(json.dumps(generated,ensure_ascii=False),encoding='utf8');os.replace(tmp,file)
        print('profesor problema',i,'muestras',len(generated),'extraídas',sum(x['answer'] is not None for x in generated),flush=True)
    target=out/'teacher.jsonl.gz';tmp=out/'teacher.jsonl.gz.tmp'
    with gzip.open(tmp,'wt',encoding='utf8') as f:
        for i in range(args.count):
            for row in json.loads((out/f'problem-{i:04d}.json').read_text(encoding='utf8')):
                f.write(json.dumps(row,ensure_ascii=False)+'\n')
    os.replace(tmp,target)
    (out/'completed.json').write_text(json.dumps({'teacher_sha256':digest(target)},indent=2),encoding='utf8')
    print('Corpus profesor completado',flush=True)

if __name__=='__main__':main()
