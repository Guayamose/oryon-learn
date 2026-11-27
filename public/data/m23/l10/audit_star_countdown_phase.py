"""Audita una fase Countdown STaR y fija sus ejemplos SFT sin resumir test."""
import argparse
import json
from pathlib import Path
from transformers import AutoTokenizer
import countdown
import star_countdown as cstar
import star_local as star
import star_vllm_phases as v

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--model-path',required=True);ap.add_argument('--round',type=int,choices=range(3),required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
    root=Path(args.run);base=Path(args.model_path);p=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    required={'family':'countdown','pilot':False,'revision':star.REV,'model_sha256':v.MODEL_SHA,'train_count':300,'test_count':200,'rounds':3,
              'samples_per_problem':8,'rationalization_attempts':1,'examples_per_problem':2,'seed_rule':v.SEED_RULE,'seed_base':3100000,
              'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,'max_new_tokens':256,'backend':'vllm',
              'groups_per_batch':4,'max_num_seqs':32,'max_model_len':1024,'kv_cache_mib':512,'gpu_memory_utilization':.35,'eager':False,
              'generator_sha256':star.digest(v.__file__),'training_code_sha256':star.digest(star.__file__),
              'countdown_sha256':star.digest(countdown.__file__),'countdown_training_sha256':star.digest(cstar.__file__)}
    if base.name!=star.REV or star.digest(base/'model.safetensors')!=v.MODEL_SHA or any(p.get(k)!=value for k,value in required.items()):raise ValueError('Protocolo, código o modelo incompatibles')
    if args.round:v.validate_adapter(root,args.round,'countdown')
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);train,test=countdown.make_tasks(300,200);hashes={}
    for split,tasks in [('test',test),('train',train)]:
        for i,task in enumerate(tasks):
            file=root/f'{split}-{args.round}-{i:04d}.json';row=json.loads(file.read_text(encoding='utf8'))
            v.validate_group(row,'countdown',task,args.round,split,i,tok);hashes[file.name]=star.digest(file)
    examples=cstar.examples(root,args.round,train);dataset=root/f'training-{args.round}.json'
    if dataset.exists():
        if json.loads(dataset.read_text(encoding='utf8'))!=examples:raise ValueError('Ejemplos incompatibles')
    else:star.save_json(dataset,examples)
    out={'scope':'Identidad, semillas, tokens y selección; no resume resultados de test.','round':args.round,'test_groups':200,'train_groups':300,
         'test_samples':1600,'primary_train_samples':2400,'sft_examples':len(examples),'training_file_sha256':star.digest(dataset),
         'protocol_sha256':star.digest(root/'protocol.json'),'audit_code_sha256':star.digest(__file__),'group_sha256':hashes}
    target=Path(args.output);target.parent.mkdir(parents=True,exist_ok=True);target.write_text(json.dumps(out,indent=2,ensure_ascii=False),encoding='utf8')
    print('Countdown fase',args.round,'validada: 500 grupos y',len(examples),'ejemplos SFT')

if __name__=='__main__':main()
