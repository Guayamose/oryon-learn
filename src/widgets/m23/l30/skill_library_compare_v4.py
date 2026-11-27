"""Compara dos pilotos de desarrollo pareados; no selecciona ni usa test."""
import argparse,hashlib,json,statistics
from collections import Counter
from pathlib import Path
from skill_library_env import make_tasks
from skill_library_constraints import SyntaxConstraint,PATTERN
from skill_library_eval import MODEL,REV,MODEL_SHA,ATTEMPTS,TOTAL_BUDGET,OUTPUT_BUDGET,PER_ATTEMPT,validate_history as validate_v3
from skill_library_eval_v4 import validate_history as validate_v4

def read(path):
    raw=Path(path).read_bytes();lines=raw.decode('utf8').splitlines();meta=json.loads(lines[0])['metadata'];rows={}
    for line in lines[1:]:
        row=json.loads(line);task=row['task_id']
        if task in rows:raise ValueError('duplicate task')
        rows[task]=row
    journal=Path(str(path)+'.calls.jsonl').read_bytes();jlines=journal.decode('utf8').splitlines()
    if json.loads(jlines[0])!={'metadata':meta}:raise ValueError('journal metadata mismatch')
    calls={}
    for line in jlines[1:]:
        event=json.loads(line);key=(event['task_id'],event['attempt'])
        if key in calls:raise ValueError('duplicate call')
        calls[key]=event
    return raw,meta,rows,journal,calls

def analyze(v3_path,v4_path):
    from transformers import AutoTokenizer
    raw3,m3,rows3,j3,calls3=read(v3_path);raw4,m4,rows4,j4,calls4=read(v4_path)
    tasks=make_tasks()[0];selected=tasks[:8];ids=[t['id'] for t in selected]
    for meta in (m3,m4):
        if (meta['model'],meta['revision'],meta['expected_model_sha256'],meta['backend'],meta['split'])!=(MODEL,REV,MODEL_SHA,'cuda','development'):
            raise ValueError('model or split differs')
        if (meta['attempts'],meta['total_token_cap'],meta['output_token_allocation'],meta['output_cap_per_attempt'])!=(ATTEMPTS,TOTAL_BUDGET,OUTPUT_BUDGET,PER_ATTEMPT):
            raise ValueError('budget differs')
        if meta['sampling']!={'temperature':.7,'top_p':1.,'top_k':0,'min_p':None,'repetition_penalty':1.}:
            raise ValueError('sampling differs')
    source=Path(__file__)
    sha=lambda name:hashlib.sha256(source.with_name(name).read_bytes()).hexdigest()
    if (m3['protocol']!=3 or m4['protocol']!='4-syntax-control' or m4['grammar']!=PATTERN
        or m3['code_sha256']!=sha('skill_library_eval.py') or m3['environment_sha256']!=sha('skill_library_env.py')
        or m4['v3_core_sha256']!=sha('skill_library_eval.py') or m4['environment_sha256']!=sha('skill_library_env.py')
        or m4['v4_code_sha256']!=sha('skill_library_eval_v4.py') or m4['constraint_sha256']!=sha('skill_library_constraints.py')):
        raise ValueError('protocol code differs')
    task_sha=hashlib.sha256(json.dumps(tasks,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
    if m3['task_sha256']!=task_sha or m4['task_sha256']!=task_sha or set(rows3)!=set(ids) or set(rows4)!=set(ids):
        raise ValueError('pilot task set differs')
    tokenizer=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=True)
    validate_v3(tasks,{(k,'retry'):v for k,v in rows3.items()},
                {(k,'retry',i):v for (k,i),v in calls3.items()},tokenizer,'development',('retry',),None)
    constraint=SyntaxConstraint(tokenizer,0);validate_v4(tasks,rows4,calls4,tokenizer,constraint)
    if len(calls3)!=8*ATTEMPTS or len(calls4)!=8*ATTEMPTS:raise ValueError('pilot call count differs')
    for key in calls3:
        a,b=calls3[key],calls4[key]
        if (a['seed'],a['prompt_sha256'],a['prompt_tokens'])!=(b['seed'],b['prompt_sha256'],b['prompt_tokens']):
            raise ValueError('paired prompt or seed differs')
    def summarize(rows,calls):
        return {'tasks':len(rows),'calls':len(calls),
                **{f'success_at_{k}':sum(row[f'success_at_{k}'] for row in rows.values()) for k in range(1,ATTEMPTS+1)},
                'mean_input_tokens':statistics.mean(row['input_tokens'] for row in rows.values()),
                'mean_output_tokens':statistics.mean(row['output_tokens'] for row in rows.values()),
                'mean_total_tokens':statistics.mean(row['total_tokens'] for row in rows.values()),
                'verdicts':dict(Counter(a['verdict'].get('error','success') for row in rows.values() for a in row['attempts'])),
                'truncated_attempts':sum(e['end_reason']=='length' for e in calls.values()),
                'mean_seconds_per_call':statistics.mean(e['seconds'] for e in calls.values()),
                'max_allocated_bytes':max(e['peak_allocated_bytes'] for e in calls.values()),
                'max_reserved_bytes':max(e['peak_reserved_bytes'] for e in calls.values())}
    a=summarize(rows3,calls3);b=summarize(rows4,calls4)
    b['constraint_seconds']=sum(e['constraint_seconds'] for e in calls4.values())
    b['constraint_callbacks']=sum(e['constraint_callbacks'] for e in calls4.values())
    return {'scope':'ocho tareas de desarrollo; control de sintaxis, no evaluación de test',
            'v3_sha256':hashlib.sha256(raw3).hexdigest(),'v3_journal_sha256':hashlib.sha256(j3).hexdigest(),
            'v4_sha256':hashlib.sha256(raw4).hexdigest(),'v4_journal_sha256':hashlib.sha256(j4).hexdigest(),
            'v3':a,'v4':b,'difference_success_at_3':b['success_at_3']-a['success_at_3'],
            'limitation':'misma semilla y prompt no garantizan misma muestra tras cambiar la distribución; '
                         'gramática restringe sintaxis canónica pero no fija operadores ni operandos correctos'}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--v3',required=True);p.add_argument('--v4',required=True);p.add_argument('--output')
    args=p.parse_args();result=analyze(args.v3,args.v4);text=json.dumps(result,ensure_ascii=False,indent=2)
    if args.output:
        path=Path(args.output)
        if path.exists():raise ValueError('refusing to overwrite')
        path.write_text(text+'\n',encoding='utf8')
    print(text)
