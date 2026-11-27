"""Audita una fase STaR GSM8K sin resumir resultados de prueba."""
import argparse
import json
from pathlib import Path
from types import SimpleNamespace
from transformers import AutoTokenizer
import star_local as star
import star_vllm_phases as runner

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--model-path',required=True)
    ap.add_argument('--train-records',required=True);ap.add_argument('--test-samples',required=True);ap.add_argument('--output',required=True);ap.add_argument('--round',type=int,choices=range(3),required=True)
    args=ap.parse_args();root=Path(args.run);base=Path(args.model_path)
    protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    expected={'family':'gsm8k','pilot':False,'revision':star.REV,'model_sha256':runner.MODEL_SHA,'backend':'vllm',
              'train_count':300,'test_count':200,'rounds':3,'samples_per_problem':8,'rationalization_attempts':1,
              'examples_per_problem':2,'generator_sha256':star.digest(runner.__file__),
              'training_code_sha256':star.digest(star.__file__),'train_sha256':star.digest(args.train_records),
              'test_sha256':star.digest(args.test_samples),'seed_rule':runner.SEED_RULE,'seed_base':1000000,
              'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,'max_new_tokens':256,
              'groups_per_batch':4,'max_num_seqs':32,'max_model_len':1024,'kv_cache_mib':512,
              'gpu_memory_utilization':.35,'eager':False}
    if base.name!=star.REV or star.digest(base/'model.safetensors')!=runner.MODEL_SHA or any(protocol.get(k)!=v for k,v in expected.items()):
        raise ValueError('Protocolo, código o fuente incompatibles')
    options=SimpleNamespace(family='gsm8k',pilot=False,train_records=args.train_records,test_samples=args.test_samples)
    train,test=runner.load_rows(options);tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    if args.round:runner.validate_adapter(root,args.round,'gsm8k')
    hashes={}
    for split,rows in [('test',test),('train',train)]:
        for i,item in enumerate(rows):
            file=root/f'{split}-{args.round}-{i:04d}.json';row=json.loads(file.read_text(encoding='utf8'))
            runner.validate_group(row,'gsm8k',item,args.round,split,i,tok);hashes[file.name]=star.digest(file)
    examples=star.build_dataset(root,args.round,len(train));dataset=root/f'training-{args.round}.json'
    if dataset.exists():
        if json.loads(dataset.read_text(encoding='utf8'))!=examples:raise ValueError('Conjunto de ajuste diferente')
    else:star.save_json(dataset,examples)
    report={'scope':'Auditoría de identidad, extracción y semillas; no resume ni usa las puntuaciones de prueba.',
            'round':args.round,'test_groups':200,'train_groups':300,'primary_train_samples':2400,'test_samples':1600,
            'sft_examples':len(examples),'training_file_sha256':star.digest(dataset),'group_sha256':hashes,
            'protocol_sha256':star.digest(root/'protocol.json'),'audit_code_sha256':star.digest(__file__)}
    out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
    print('Fase',args.round,'validada: 200 grupos test, 300 train y',len(examples),'ejemplos train para SFT')

if __name__=='__main__':main()
