"""Evalúa el alumno destilado con el mismo motor, problemas y semillas que STaR vLLM."""
import argparse
import hashlib
import importlib.metadata
import json
from pathlib import Path
import random
from types import SimpleNamespace
from transformers import AutoTokenizer

import star_local as star
import star_vllm_phases as runner

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--star-run',required=True)
    ap.add_argument('--star-audit',required=True);ap.add_argument('--distill-run',required=True);ap.add_argument('--teacher-pool',required=True)
    ap.add_argument('--teacher-samples',required=True);ap.add_argument('--train-records',required=True);ap.add_argument('--test-samples',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args()
    base=Path(args.model_path);run=Path(args.star_run);distill=Path(args.distill_run);out=Path(args.output)
    protocol=json.loads((run/'protocol.json').read_text(encoding='utf8'))
    audit=json.loads(Path(args.star_audit).read_text(encoding='utf8'))
    if (protocol.get('family')!='gsm8k' or protocol.get('pilot') is not False or protocol.get('backend')!='vllm' or
        protocol.get('generator_sha256')!=star.digest(runner.__file__) or
        protocol.get('train_sha256')!=star.digest(args.train_records) or protocol.get('test_sha256')!=star.digest(args.test_samples) or
        protocol.get('model_sha256')!=runner.MODEL_SHA or base.name!=star.REV or star.digest(base/'model.safetensors')!=runner.MODEL_SHA or
        audit.get('protocol_sha256')!=star.digest(run/'protocol.json') or
        audit.get('auditor_sha256')!=star.digest(Path(__file__).with_name('audit_star_gsm8k_vllm.py')) or len(audit.get('group_sha256',{}))!=1700 or
        audit.get('costs',{}).get('primary_train_samples')!=7200 or audit.get('costs',{}).get('internal_test_samples')!=6400):
        raise ValueError('Campaña STaR o auditoría incompatibles')
    for name,sha in audit['group_sha256'].items():
        if star.digest(run/name)!=sha:raise ValueError('Grupo STaR cambiado tras auditoría')
    student=json.loads((run/'training-2.json').read_text(encoding='utf8'))
    examples=json.loads((distill/'teacher_training.json').read_text(encoding='utf8'))
    meta=json.loads((distill/'protocol.json').read_text(encoding='utf8'))
    pool=Path(args.teacher_pool);pool_meta=json.loads((pool.parent/'pool-manifest.json').read_text(encoding='utf8'))
    candidates=json.loads(pool.read_text(encoding='utf8'));chosen=random.Random(91).sample(candidates,len(student))
    if (not student or examples!=chosen or len(examples)!=meta.get('examples') or meta.get('selection_seed')!=91 or
        meta.get('star_protocol_sha256')!=star.digest(run/'protocol.json') or
        meta.get('teacher_sha256')!=star.digest(args.teacher_samples) or
        meta.get('prepared_pool_sha256')!=star.digest(pool) or pool_meta.get('pool_sha256')!=star.digest(pool) or
        pool_meta.get('teacher_sha256')!=star.digest(args.teacher_samples) or
        meta.get('code_sha256')!=star.digest(Path(__file__).with_name('distill_compare.py'))):
        raise ValueError('Selección docente o fuentes incompatibles')
    adapter=distill/'teacher_adapter';complete=json.loads((adapter/'completed.json').read_text(encoding='utf8'))
    config=json.loads((adapter/'run_config.json').read_text(encoding='utf8'))
    peft=json.loads((adapter/'adapter_config.json').read_text(encoding='utf8'))
    examples_sha=hashlib.sha256(json.dumps(examples,sort_keys=True,ensure_ascii=False).encode('utf8')).hexdigest()
    prompt_sha=hashlib.sha256(json.dumps([star.prompt(x['question']) for x in examples],ensure_ascii=False).encode('utf8')).hexdigest()
    expected={'model_sha256':runner.MODEL_SHA,'code_sha256':star.digest(star.__file__),'examples_sha256':examples_sha,
              'prompts_sha256':prompt_sha,'seed':44,'batch':4,'lr':2e-4,'max_length':768,'checkpoint_batches':25}
    if (complete.get('examples')!=len(examples) or complete.get('seed')!=44 or
        complete.get('adapter_sha256')!=star.digest(adapter/'adapter_model.safetensors') or
        any(config.get(k)!=v for k,v in expected.items()) or peft.get('r')!=8 or peft.get('lora_alpha')!=16 or
        peft.get('lora_dropout')!=.05 or set(peft.get('target_modules',[]))!={'q_proj','v_proj'}):
        raise ValueError('SFT docente incompatible')
    opts=SimpleNamespace(family='gsm8k',pilot=False,train_records=args.train_records,test_samples=args.test_samples)
    _,test=runner.load_rows(opts)
    meta_eval={'backend':'vllm','vllm':importlib.metadata.version('vllm'),'revision':star.REV,
               'torch':importlib.metadata.version('torch'),'transformers':importlib.metadata.version('transformers'),
               'peft':importlib.metadata.version('peft'),
               'star_protocol_sha256':star.digest(run/'protocol.json'),'star_audit_sha256':star.digest(args.star_audit),
               'teacher_protocol_sha256':star.digest(distill/'protocol.json'),'teacher_adapter_sha256':complete['adapter_sha256'],
               'teacher_training_sha256':star.digest(distill/'teacher_training.json'),'teacher_pool_sha256':star.digest(pool),
               'teacher_samples_sha256':star.digest(args.teacher_samples),'teacher_run_config_sha256':star.digest(adapter/'run_config.json'),
               'teacher_adapter_config_sha256':star.digest(adapter/'adapter_config.json'),'teacher_completed_sha256':star.digest(adapter/'completed.json'),
               'test_sha256':star.digest(args.test_samples),'generator_sha256':star.digest(runner.__file__),
               'evaluation_code_sha256':star.digest(__file__),'count':200,'samples':8,'round':3,
               'seed_rule':runner.SEED_RULE,'seed_base':1000000,'temperature':.8,'top_p':.9,'top_k':-1,
               'repetition_penalty':1.1,'max_new_tokens':256,'groups_per_batch':4,'max_num_seqs':32,
               'max_model_len':1024,'kv_cache_mib':512,'gpu_memory_utilization':.35,'eager':False,
               'seed_caveat':'Las semillas identifican solicitudes; la reproducción de tokens no es bit a bit garantizada.'}
    out.mkdir(parents=True,exist_ok=True);manifest=out/'protocol.json'
    if manifest.exists():
        if json.loads(manifest.read_text(encoding='utf8'))!=meta_eval:raise ValueError('Protocolo de evaluación diferente')
    else:star.save_json(manifest,meta_eval)
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token
    gen=SimpleNamespace(family='gsm8k',round=3,split='test')
    runner.generate(gen,base,out,test,tok,adapter_override=adapter)
    star.summarize(out,3,len(test))

if __name__=='__main__':main()
