"""Comprueba trazas y éxito de una condición completa de difusión textual."""
import argparse
import hashlib
import json
import math
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('result')
p.add_argument('--checkpoint',required=True)
p.add_argument('--protocol',default='public/data/p13/l09/language_eval_protocol.json')
a=p.parse_args()
path=Path(a.result);raw=path.read_bytes();data=json.loads(raw);c=data['contract']
plan=json.loads(Path(a.protocol).read_text(encoding='utf-8'))
case=next(x for x in plan['cases'] if all(c[k]==x[k] for k in ('goal','second_goal','instruction')))
assert path.name==f"specialist-{case['name']}.json"
with Path(a.checkpoint).open('rb') as f:
    checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
assert c['checkpoint_sha256']==checkpoint_hash and c['device_type']==plan['device_type']
assert c['torch']==plan['torch'] and c['episodes']==100 and c['eval_seed']==70000
assert c['evaluation_seeds']==list(range(70000,70100)) and c['max_steps'] is None and c['shape']=='t'
assert c['instruction_protocol']==plan['instruction_protocol'] and c['chunk_transition']==plan['chunk_transition']
records=data['records'];assert len(records)==100 and [r['seed'] for r in records]==list(range(70000,70100))
for r in records:
    trace=r['trace'];assert type(r['success']) is bool and r['steps']==len(trace) and 1<=len(trace)<=300
    phase=0;achieved=False
    for i,frame in enumerate(trace):
        assert frame['phase']==phase
        for key in ('action','agent','object'):
            assert len(frame[key])==2 and all(math.isfinite(x) for x in frame[key])
        assert all(0<=x<=512 for x in frame['action'])
        assert math.isfinite(frame['angle']) and 0<=frame['coverage']<=1
        if frame['coverage']>=.95:
            if phase==0 and c['second_goal'] is not None:phase=1
            else:assert i==len(trace)-1;achieved=True
    assert achieved==r['success']
    if not achieved:assert len(trace)==300
k=sum(r['success'] for r in records);assert data['successes']==k and data['episodes']==100
z=1.96;n=100;den=1+z*z/n;center=(k/n+z*z/(2*n))/den
half=z*math.sqrt(k/n*(1-k/n)/n+z*z/(4*n*n))/den
interval=[max(0.,center-half),min(1.,center+half)]
assert all(abs(x-y)<1e-8 for x,y in zip(interval,data['wilson95']))
audit={'policy':'specialist','case':case['name'],'successes':k,'episodes':n,'wilson95':interval,
       'mean_final_coverage':sum(r['trace'][-1]['coverage'] for r in records)/n,
       'result_sha256':hashlib.sha256(raw).hexdigest(),'checkpoint_sha256':checkpoint_hash,
       'scope':'Semillas, trazas y éxito; no mide variación entre entrenamientos.'}
Path(str(path)+'.audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(audit,ensure_ascii=False,indent=2))
