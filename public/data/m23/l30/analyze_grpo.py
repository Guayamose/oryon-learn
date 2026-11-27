"""Audita un diario completo GRPO sin cargar los pesos del modelo."""
import argparse
import hashlib
import json
import math
import statistics
from pathlib import Path
from environment import episode, split_tasks
from sft_trajectories import SMALL_MODEL, SMALL_REV


def action_spans(ids,mask):
    if len(ids)!=len(mask) or any(type(m) is not int or m not in (0,1) for m in mask):
        raise ValueError('máscara inválida')
    spans=[];i=0
    while i<len(mask):
        if not mask[i]:i+=1;continue
        end=i
        while end<len(mask) and mask[end]:end+=1
        spans.append(ids[i:end]);i=end
    return spans


def analyze(path,report_path,tokenizer):
    raw=Path(path).read_bytes();rows=[json.loads(line) for line in raw.decode('utf8').splitlines()]
    report=json.loads(Path(report_path).read_text(encoding='utf8'))
    if (report['model'],report['revision'],report['updates'],report['group'],report['seed'],
        report.get('dtype'),report.get('tf32'))!=(SMALL_MODEL,SMALL_REV,128,4,3033,'float32',False):
        raise ValueError('identidad GRPO distinta')
    if hashlib.sha256(raw).hexdigest()!=report['rollouts_sha256'] or len(rows)!=128:
        raise ValueError('diario incompleto o distinto del informe')
    train,_,_=split_tasks(seed=3030);success=truncated=zero_variance=actions=0;tokens=[];turns=[];sequence_lengths=[]
    for step,item in enumerate(rows):
        if item['step']!=step or len(item['group'])!=4:raise ValueError('grupo incompleto o desordenado')
        task=train[step];rewards=[]
        for index,row in enumerate(item['group']):
            if row['task']!=task['id'] or row['seed']!=3033+step*4+index:
                raise ValueError('tarea o semilla distinta')
            spans=action_spans(row['ids'],row['mask'])
            if sum(map(len,spans))!=len(row['sampled_logprobs']) or not all(math.isfinite(x) for x in row['sampled_logprobs']):
                raise ValueError('logprobs y acciones no coinciden')
            trace=row['trace'];partial=bool(trace.get('truncated'))
            texts=[m['content'] for m in trace['messages'] if m['role']=='assistant']
            if partial:
                if trace['reward']!=0 or trace['truncated_token_ids']!=spans[-1] or spans[-1][-1]==tokenizer.eos_token_id:
                    raise ValueError('truncación inválida')
                texts.append(trace['truncated_text']);truncated+=1
            else:
                replies=iter(texts)
                rebuilt=episode(task,lambda _:next(replies))
                if rebuilt!=trace:raise ValueError('traza o recompensa no reconstruible')
            if len(spans)!=len(texts) or len(spans)!=trace['turns']:
                raise ValueError('número de turnos distinto')
            for j,(span,text) in enumerate(zip(spans,texts)):
                completed=not partial or j<len(spans)-1
                if completed and span[-1]!=tokenizer.eos_token_id:raise ValueError('falta EOS')
                decoded=tokenizer.decode(span[:-1] if completed else span,skip_special_tokens=False,
                                         clean_up_tokenization_spaces=False)
                if decoded!=text:raise ValueError('texto no coincide con IDs')
            reward=trace['reward'];rewards.append(reward);success+=reward
            actions+=1;tokens.append(sum(row['mask']));turns.append(trace['turns']);sequence_lengths.append(len(row['ids']))
        metrics=item['metrics'];mean=sum(rewards)/4
        if metrics['reward_mean']!=mean or metrics['zero_variance']!=(len(set(rewards))==1):
            raise ValueError('métricas de recompensa alteradas')
        if metrics['truncated']!=sum(bool(r['trace'].get('truncated')) for r in item['group']):
            raise ValueError('métrica de truncación alterada')
        if not all(math.isfinite(metrics[k]) for k in ('loss','policy','kl')):raise ValueError('objetivo no finito')
        zero_variance+=metrics['zero_variance']
    return {'report_sha256':hashlib.sha256(Path(report_path).read_bytes()).hexdigest(),
            'rollouts_sha256':hashlib.sha256(raw).hexdigest(),'groups':len(rows),'episodes':actions,
            'successes':success,'success_rate':success/actions,'truncated':truncated,
            'zero_variance_groups':zero_variance,'mean_action_tokens':statistics.mean(tokens),
            'mean_turns':statistics.mean(turns),'one_turn_episodes':turns.count(1),
            'two_turn_episodes':turns.count(2),'mean_sequence_tokens':statistics.mean(sequence_lengths),
            'max_sequence_tokens':max(sequence_lengths),
            'first_16_mean_reward':statistics.mean(r['metrics']['reward_mean'] for r in rows[:16]),
            'last_16_mean_reward':statistics.mean(r['metrics']['reward_mean'] for r in rows[-16:]),
            'max_reserved_bytes':max(r['metrics']['peak_reserved_bytes'] for r in rows),
            'limitation':'métricas de entrenamiento, una semilla y verificador sintético; no sustituyen evaluación reservada'}


if __name__=='__main__':
    from transformers import AutoTokenizer
    p=argparse.ArgumentParser();p.add_argument('--input',required=True);p.add_argument('--report',required=True)
    p.add_argument('--output',required=True);args=p.parse_args()
    tokenizer=AutoTokenizer.from_pretrained(SMALL_MODEL,revision=SMALL_REV,local_files_only=True)
    result=analyze(args.input,args.report,tokenizer);out=Path(args.output)
    if out.exists():raise ValueError('refusing to overwrite')
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(json.dumps(result,ensure_ascii=False))
