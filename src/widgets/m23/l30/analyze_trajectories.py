"""Resume coste y tasas de colección, separando particiones y filas completas."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
from collect_trajectories import MODEL,REV,WEIGHTS_SHA256,validate_rows
from environment import split_tasks

def analyze(path):
    path=Path(path)
    raw=path.read_bytes()
    lines=raw.decode('utf8').splitlines()
    if not lines:raise ValueError('empty collection')
    metadata=json.loads(lines[0])['metadata']
    if (metadata.get('model'),metadata.get('revision'),metadata.get('protocol'),
        metadata.get('expected_model_sha256'))!=(MODEL,REV,4,WEIGHTS_SHA256):
        raise ValueError('unexpected teacher or protocol')
    sizes=metadata['split_sizes']
    rows=[json.loads(line) for line in lines[1:]]
    splits=split_tasks(*sizes,seed=metadata['seed'])
    validate_rows(rows,splits)
    summary={}
    for name,expected in zip(('train','validation','test'),sizes):
        subset=[row for row in rows if row['split']==name]
        summary[name]={'expected':expected,'collected':len(subset),
                       'successes':sum(row['trace']['reward'] for row in subset),
                       'tool_valid':sum(row['trace']['tool_valid'] for row in subset)}
    usages=[u for row in rows for u in row['usage']]
    def observed_sum(key):
        values=[u.get(key) for u in usages]
        return sum(values) if all(type(v) is int and v>=0 for v in values) else None
    timings=[u.get('wall_seconds') for u in usages]
    journal=Path(str(path)+'.calls.jsonl')
    call_report=None
    if journal.exists():
        journal_raw=journal.read_bytes()
        journal_lines=journal_raw.decode('utf8').splitlines()
        if not journal_lines or json.loads(journal_lines[0])!={'metadata':metadata}:
            raise ValueError('call journal configuration mismatch')
        events=[json.loads(line) for line in journal_lines[1:]]
        costs=[event['usage'] for event in events]
        if len(costs)<len(usages):raise ValueError('call journal is shorter than the collection')
        def signature(event):
            return json.dumps(event,sort_keys=True,ensure_ascii=False)
        available=Counter(map(signature,events))
        indices={(name,task['id']):sum(sizes[:part])+i
                 for part,(name,group) in enumerate(zip(('train','validation','test'),splits))
                 for i,task in enumerate(group)}
        for row in rows:
            for turn,message_index in enumerate((1,4)):
                event={'split':row['split'],'task_id':row['task']['id'],'turn':turn,
                       'seed':metadata['seed']+2*indices[(row['split'],row['task']['id'])]+turn,
                       'content':row['trace']['messages'][message_index]['content'],'usage':row['usage'][turn]}
                key=signature(event)
                if available[key]<1:raise ValueError('completed episode lacks a matching call journal entry')
                available[key]-=1
        def journal_sum(key):
            values=[u.get(key) for u in costs]
            return sum(values) if all(type(v) is int and v>=0 for v in values) else None
        call_report={'sha256':hashlib.sha256(journal_raw).hexdigest(),
                     'received_responses':len(costs),
                     'responses_beyond_completed_episodes':len(costs)-len(usages),
                     'input_tokens':journal_sum('prompt_tokens'),
                     'output_tokens':journal_sum('completion_tokens'),
                     'total_tokens':journal_sum('total_tokens')}
    return {'collection_sha256':hashlib.sha256(raw).hexdigest(),'metadata':metadata,'splits':summary,
            'complete':len(rows)==sum(sizes),'requests':len(usages),
            'input_tokens':observed_sum('prompt_tokens'),'output_tokens':observed_sum('completion_tokens'),
            'total_tokens':observed_sum('total_tokens'),
            'wall_seconds':sum(timings) if all(type(x) in (int,float) and x>=0 for x in timings) else None,
            'call_journal':call_report,
            'finish_reasons':dict(Counter(str(u.get('finish_reason')) for u in usages)),
            'limitation':'nombre y hashes esperados no verifican por sí solos el servidor; '
                         'llamadas sin respuesta o interrumpidas antes de guardarse pueden tener coste no observado'}

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--input',required=True)
    parser.add_argument('--output');parser.add_argument('--require-complete',action='store_true')
    args=parser.parse_args();result=analyze(args.input)
    if args.require_complete and not result['complete']:raise ValueError('collection incomplete')
    text=json.dumps(result,ensure_ascii=False,indent=2)
    if args.output:Path(args.output).write_text(text,encoding='utf8')
    print(text,flush=True)
