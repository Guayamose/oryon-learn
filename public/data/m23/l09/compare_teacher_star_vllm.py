"""Contraste pareado de alumno docente y STaR con la misma evaluación vLLM."""
import argparse
import gzip
import json
import random
from pathlib import Path
from types import SimpleNamespace
from transformers import AutoTokenizer

import star_local as star
import star_vllm_phases as runner

def interval(values):
    rng=random.Random(73);draws=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(2000))
    return {'mean':sum(values)/len(values),'bootstrap_95':[draws[49],draws[1949]]}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--star-run',required=True)
    ap.add_argument('--star-audit',required=True);ap.add_argument('--teacher-eval',required=True);ap.add_argument('--distill-run',required=True)
    ap.add_argument('--teacher-samples',required=True);ap.add_argument('--teacher-pool',required=True)
    ap.add_argument('--train-records',required=True);ap.add_argument('--test-samples',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args()
    base=Path(args.model_path);run=Path(args.star_run);teacher=Path(args.teacher_eval);distill=Path(args.distill_run)
    plan=json.loads((run/'protocol.json').read_text(encoding='utf8'));audit=json.loads(Path(args.star_audit).read_text(encoding='utf8'))
    eval_meta=json.loads((teacher/'protocol.json').read_text(encoding='utf8'));distill_meta=json.loads((distill/'protocol.json').read_text(encoding='utf8'))
    adapter=json.loads((distill/'teacher_adapter'/'completed.json').read_text(encoding='utf8'))
    if (base.name!=star.REV or star.digest(base/'model.safetensors')!=runner.MODEL_SHA or
        plan.get('family')!='gsm8k' or plan.get('backend')!='vllm' or plan.get('pilot') is not False or
        plan.get('generator_sha256')!=star.digest(runner.__file__) or
        plan.get('train_sha256')!=star.digest(args.train_records) or plan.get('test_sha256')!=star.digest(args.test_samples) or
        audit.get('protocol_sha256')!=star.digest(run/'protocol.json') or audit.get('costs',{}).get('primary_train_samples')!=7200 or
        audit.get('auditor_sha256')!=star.digest(Path(__file__).with_name('audit_star_gsm8k_vllm.py')) or len(audit.get('group_sha256',{}))!=1700 or
        eval_meta.get('star_audit_sha256')!=star.digest(args.star_audit) or eval_meta.get('star_protocol_sha256')!=star.digest(run/'protocol.json') or
        eval_meta.get('teacher_protocol_sha256')!=star.digest(distill/'protocol.json') or
        eval_meta.get('teacher_adapter_sha256')!=adapter.get('adapter_sha256') or
        adapter.get('adapter_sha256')!=star.digest(distill/'teacher_adapter'/'adapter_model.safetensors') or
        eval_meta.get('teacher_training_sha256')!=star.digest(distill/'teacher_training.json') or
        eval_meta.get('teacher_pool_sha256')!=star.digest(args.teacher_pool) or
        eval_meta.get('teacher_samples_sha256')!=star.digest(args.teacher_samples) or
        eval_meta.get('teacher_run_config_sha256')!=star.digest(distill/'teacher_adapter'/'run_config.json') or
        eval_meta.get('teacher_adapter_config_sha256')!=star.digest(distill/'teacher_adapter'/'adapter_config.json') or
        eval_meta.get('teacher_completed_sha256')!=star.digest(distill/'teacher_adapter'/'completed.json') or
        eval_meta.get('test_sha256')!=star.digest(args.test_samples) or
        eval_meta.get('evaluation_code_sha256')!=star.digest(Path(__file__).with_name('evaluate_teacher_vllm.py')) or
        eval_meta.get('generator_sha256')!=star.digest(runner.__file__) or distill_meta.get('teacher_sha256')!=star.digest(args.teacher_samples)):
        raise ValueError('Fuentes o procedencia incompatibles')
    for name,sha in audit['group_sha256'].items():
        if star.digest(run/name)!=sha:raise ValueError('Grupo STaR cambiado tras auditoría')
    fields=('backend','vllm','torch','transformers','peft','revision','temperature','top_p','top_k','repetition_penalty','max_new_tokens',
            'seed_rule','seed_base','groups_per_batch','max_num_seqs','max_model_len','kv_cache_mib','gpu_memory_utilization','eager')
    if any(eval_meta.get(key)!=plan.get(key) for key in fields) or eval_meta.get('count')!=200 or eval_meta.get('samples')!=8:
        raise ValueError('La evaluación docente no reproduce el protocolo STaR')
    opts=SimpleNamespace(family='gsm8k',pilot=False,train_records=args.train_records,test_samples=args.test_samples)
    _,test=runner.load_rows(opts);tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    left=[];right=[];hashes={}
    for i,item in enumerate(test):
        a=run/f'test-3-{i:04d}.json';b=teacher/f'test-3-{i:04d}.json'
        x=json.loads(a.read_text(encoding='utf8'));y=json.loads(b.read_text(encoding='utf8'))
        runner.validate_group(x,'gsm8k',item,3,'test',i,tok);runner.validate_group(y,'gsm8k',item,3,'test',i,tok)
        left.append(x);right.append(y);hashes[b.name]=star.digest(b)
    differences={}
    for k in (1,8):
        values=[]
        for a,b in zip(left,right):
            ca=sum(s['correct']==1 for s in a['samples']);cb=sum(s['correct']==1 for s in b['samples'])
            values.append((cb-ca)/8 if k==1 else int(cb>0)-int(ca>0))
        differences[f'pass{k}_teacher_minus_star']=interval(values)
    length=[sum(x['tokens_out'] for x in b['samples'])/8-sum(x['tokens_out'] for x in a['samples'])/8 for a,b in zip(left,right)]
    differences['mean_tokens_teacher_minus_star']=interval(length)
    with gzip.open(args.teacher_samples,'rt',encoding='utf8') as f:teacher_samples=[json.loads(s) for s in f if s.strip()]
    if len(teacher_samples)!=2400 or any('seconds' not in row for row in teacher_samples):raise ValueError('Corpus docente incompleto')
    result={'scope':'Contraste pareado sobre los mismos problemas; no demuestra causalidad ni igual cómputo.',
            'paired':differences,'selected_sft_examples':distill_meta['examples'],'star_costs':audit['costs'],
            'star_recorded_phase_wall_seconds':audit['recorded_phase_wall_seconds'],'star_timing_note':audit['timing_note'],
            'teacher_generation_samples':len(teacher_samples),'teacher_generation_seconds':sum(r['seconds'] for r in teacher_samples),
            'teacher_sft_seconds':adapter['seconds'],'teacher_test_samples':sum(len(row['samples']) for row in right),
            'teacher_test_seconds':sum(row['seconds'] for row in right),
            'wall_note':'Segundos de pared bajo concurrencia; las llamadas por lote se reparten entre solicitudes y excluyen carga.',
            'star_protocol_sha256':star.digest(run/'protocol.json'),'star_audit_sha256':star.digest(args.star_audit),
            'teacher_eval_protocol_sha256':star.digest(teacher/'protocol.json'),'teacher_distill_protocol_sha256':star.digest(distill/'protocol.json'),
            'teacher_group_sha256':hashes,'comparison_code_sha256':star.digest(__file__)}
    output=Path(args.output);output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print('Contraste pareado completo:',len(test),'problemas y ocho muestras por política')

if __name__=='__main__':main()
