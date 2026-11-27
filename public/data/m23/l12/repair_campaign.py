"""Reparación real de tipos corruptos, partiendo de las llamadas base observadas."""
import argparse
import copy
import hashlib
import json
from pathlib import Path
import time
from campaign import parse_unique
from server_campaign import LocalServer,MODEL,REVISION,SHAS
from tool_bank import make_cases,tool_bank,validate_call


def prepare(base_path):
    raw=Path(base_path).read_bytes();lines=[json.loads(line) for line in raw.decode('utf8').splitlines()]
    meta=lines[0]['metadata']
    if (meta.get('model'),meta.get('revision'),meta.get('device'),meta.get('limit'))!=(MODEL,REVISION,'cuda',150):
        raise ValueError('unexpected base campaign')
    if meta.get('expected_model_sha256')!=SHAS:raise ValueError('unexpected base model hashes')
    base=[row for row in lines[1:] if row['mode']=='8' and not row['constrained']]
    selected={row['id']:row for row in base}
    if len(base)!=150 or len(selected)!=150 or set(selected)!=set(range(150)):raise ValueError('base condition incomplete')
    cases=make_cases(150);bank=tool_bank(8);items=[]
    for case in cases:
        row=selected[case['id']]
        if not row['initial']['exact'] or row['attempts'][0]['proposal']!=case['expected']:
            raise ValueError('base proposal was not exact')
        corrupted=copy.deepcopy(row['attempts'][0]['proposal'])
        key=next(iter(corrupted['arguments']));value=corrupted['arguments'][key]
        corrupted['arguments'][key]=0 if isinstance(value,str) else 'not_an_integer'
        valid,error=validate_call(corrupted,bank)
        if valid:raise ValueError('corruption failed to violate schema')
        items.append((case,corrupted,error))
    return hashlib.sha256(raw).hexdigest(),items,bank


def run_one(server,case,corrupted,error,bank):
    schemas=json.dumps(bank,ensure_ascii=False,separators=(',',':'))
    system=('Choose exactly one tool for the user request. Return only a JSON object '
            'with keys name and arguments. Use the exact argument values requested. '
            'Available tool schemas: '+schemas)
    messages=[{'role':'system','content':system},{'role':'user','content':case['question']},
              {'role':'assistant','content':json.dumps(corrupted,ensure_ascii=False)},
              {'role':'user','content':'Validation error: '+error+'. Return a corrected JSON object.'}]
    start=time.perf_counter()
    response=server.create_chat_completion(messages=messages,max_tokens=128,temperature=0,
                                           seed=1000+case['id'],grammar=None)
    seconds=time.perf_counter()-start;usage=response.get('usage',{})
    if any(type(usage.get(k)) is not int or usage[k]<0 for k in ('prompt_tokens','completion_tokens')):
        raise RuntimeError('model token usage missing')
    text=response['choices'][0]['message'].get('content') or ''
    try:
        proposal=parse_unique(text);valid,reason=validate_call(proposal,bank)
    except ValueError as exc:
        proposal=None;valid=False;reason=str(exc)
    return {'id':case['id'],'family':case['family'],'corrupted':corrupted,'validation_error':error,
            'raw':text,'proposal':proposal,'valid':bool(valid),
            'exact':bool(valid and proposal==case['expected']),'post_error':reason,'usage':usage,'seconds':seconds}


def main():
    p=argparse.ArgumentParser();p.add_argument('--base',required=True);p.add_argument('--output',required=True)
    p.add_argument('--port',type=int,default=11441);p.add_argument('--batch-rows',type=int);args=p.parse_args()
    if args.batch_rows is not None and args.batch_rows<1:raise ValueError('invalid batch size')
    digest,items,bank=prepare(args.base)
    meta={'model':MODEL,'revision':REVISION,'expected_model_sha256':SHAS,'device':'cuda',
          'base_sha256':digest,'n':150,'corruption':'wrong type in first argument',
          'max_tokens':128,'temperature':0,'server':'llama.cpp b9354 9777256c3'}
    output=Path(args.output);done=set()
    if output.exists() and output.stat().st_size:
        lines=output.read_text(encoding='utf8').splitlines()
        if json.loads(lines[0])!={'metadata':meta}:raise ValueError('configuration mismatch')
        for line in lines[1:]:
            row=json.loads(line)
            if row['id'] in done:raise ValueError('duplicate case')
            done.add(row['id'])
    server=LocalServer(args.port);written=0
    with output.open('a',encoding='utf8') as out:
        if out.tell()==0:out.write(json.dumps({'metadata':meta})+'\n');out.flush()
        for case,corrupted,error in items:
            if case['id'] in done:continue
            row=run_one(server,case,corrupted,error,bank)
            out.write(json.dumps(row,ensure_ascii=False)+'\n');out.flush()
            print(case['id'],row['valid'],row['exact'],flush=True);written+=1
            if args.batch_rows is not None and written>=args.batch_rows:return

if __name__=='__main__':main()
