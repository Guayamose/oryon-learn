"""Comprueba una condición VLA completa y su máquina de estados, sin modificarla."""
import argparse
import hashlib
import json
import math
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('result')
p.add_argument('--protocol',default='public/data/p13/l09/language_eval_protocol.json')
a=p.parse_args()
path=Path(a.result)
raw=path.read_bytes()
data=json.loads(raw)
plan_bytes=Path(a.protocol).read_bytes()
plan=json.loads(plan_bytes)
c=data['contract']
case=next(x for x in plan['cases'] if all(c[k]==x[k] for k in ('goal','second_goal','instruction')))
assert path.name in (f"base-{case['name']}.json",f"lora-{case['name']}.json")
policy=path.name.split('-',1)[0]
assert c['checkpoint_sha256']==(None if policy=='base' else plan['lora_sha256'])
assert c['protocol_sha256']==hashlib.sha256(plan_bytes).hexdigest()
assert all(c[k]==plan[k] for k in ('episodes','eval_seed','batch','autocast','max_steps','device_type','torch','rng'))
assert c['base_sha256']==plan['base_sha256'] and c['record_noise_hash'] is False
assert c['instruction_protocol']==plan['instruction_protocol'] and c['chunk_transition']==plan['chunk_transition']
records=data['records']
assert len(records)==100 and [r['seed'] for r in records]==list(range(70000,70100))
clipped=components=0
for r in records:
    trace=r['trace']
    assert type(r['success']) is bool and r['steps']==len(trace) and 1<=len(trace)<=300
    phase=0; achieved=False
    for index,frame in enumerate(trace):
        assert frame['phase']==phase
        assert all(len(frame[k])==2 for k in ('action','raw_action','agent','object'))
        assert all(math.isfinite(x) for k in ('action','raw_action','agent','object') for x in frame[k])
        assert math.isfinite(frame['angle']) and 0<=frame['coverage']<=1
        for action,raw_action in zip(frame['action'],frame['raw_action']):
            assert abs(action-min(512.,max(0.,raw_action)))<1e-4
            clipped+=int(raw_action<0 or raw_action>512);components+=1
        if frame['coverage']>=.95:
            if phase==0 and c['second_goal'] is not None:
                phase=1
            else:
                assert index==len(trace)-1
                achieved=True
    assert achieved==r['success']
    if not achieved:
        assert len(trace)==300
k=sum(r['success'] for r in records)
assert data['successes']==k and data['episodes']==100
assert abs(data['fraction_clipped_components']-clipped/components)<1e-12
z=1.96;n=100;den=1+z*z/n
center=(k/n+z*z/(2*n))/den
half=z*math.sqrt(k/n*(1-k/n)/n+z*z/(4*n*n))/den
interval=[max(0.,center-half),min(1.,center+half)]
assert all(abs(x-y)<1e-8 for x,y in zip(interval,data['wilson95']))
audit={'policy':policy,'case':case['name'],'successes':k,'episodes':n,'wilson95':interval,
       'mean_final_coverage':sum(r['trace'][-1]['coverage'] for r in records)/n,
       'clipped_components':clipped,'components':components,
       'result_sha256':hashlib.sha256(raw).hexdigest(),
       'scope':'Semillas, trazas, recorte y éxito; no demuestra generalización entre entrenamientos'}
Path(str(path)+'.audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(audit,ensure_ascii=False,indent=2))
