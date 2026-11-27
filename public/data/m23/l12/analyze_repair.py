"""Analiza reparaciones inducidas y control pareado de llamadas corruptas."""
import json
from pathlib import Path
import sys
from analyze_campaign import interval
from campaign import parse_unique
from repair_campaign import prepare
from tool_bank import validate_call


def analyze(base,lines):
    digest,items,bank=prepare(base)
    if not lines or lines[0].get('metadata',{}).get('base_sha256')!=digest:
        raise ValueError('base campaign hash mismatch')
    rows=lines[1:]
    if len(rows)!=150 or {r['id'] for r in rows}!=set(range(150)):
        raise ValueError('complete 150 paired cases required')
    by_id={r['id']:r for r in rows};observations=[]
    for case,corrupted,error in items:
        row=by_id[case['id']]
        if row['family']!=case['family'] or row['corrupted']!=corrupted or row['validation_error']!=error:
            raise ValueError('corruption or provenance mismatch')
        control_valid,_=validate_call(corrupted,bank)
        try:
            proposal=parse_unique(row['raw']);valid,_=validate_call(proposal,bank)
        except ValueError:
            proposal=None;valid=False
        exact=bool(valid and proposal==case['expected'])
        if row['proposal']!=proposal or row['valid']!=bool(valid) or row['exact']!=exact:
            raise ValueError('post-repair classification mismatch')
        observations.append({'family':case['family'],'control_valid':int(control_valid),
                             'control_exact':int(corrupted==case['expected']),
                             'post_valid':int(valid),'post_exact':int(exact),
                             'usage':row['usage'],'seconds':row['seconds']})
    metrics={}
    for field in ('control_valid','control_exact','post_valid','post_exact'):
        fn=lambda row:row[field]
        metrics[field]={'count':sum(fn(r) for r in observations),'rate':sum(fn(r) for r in observations)/150,
                        'interval_95':interval(observations,fn)}
    paired={}
    for name in ('valid','exact'):
        delta=lambda row:row['post_'+name]-row['control_'+name]
        paired[name]={'difference':sum(delta(r) for r in observations)/150,
                      'interval_95':interval(observations,delta)}
    return {'n':150,'metadata':lines[0]['metadata'],'metrics':metrics,
            'paired_differences':paired,
            'mean_prompt_tokens':sum(r['usage']['prompt_tokens'] for r in observations)/150,
            'mean_completion_tokens':sum(r['usage']['completion_tokens'] for r in observations)/150,
            'mean_seconds':sum(r['seconds'] for r in observations)/150,
            'limitation':'error de tipo inyectado a una llamada base válida; no tasa espontánea de errores; '
                         'bootstrap agrupado condicionado a ocho familias sintéticas'}


if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit('usage: analyze_repair.py base.jsonl repairs.jsonl')
    with open(sys.argv[2],encoding='utf8') as f:lines=[json.loads(line) for line in f]
    print(json.dumps(analyze(sys.argv[1],lines),ensure_ascii=False,indent=2))
