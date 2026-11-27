"""Compara trazas diagnósticas escalar/lote sin decidir tolerancias por el usuario."""
import argparse,json,math
from pathlib import Path

p=argparse.ArgumentParser();p.add_argument('--scalar',required=True);p.add_argument('--batch',required=True);p.add_argument('--out',required=True);a=p.parse_args()
s=json.loads(Path(a.scalar).read_text(encoding='utf-8'));b=json.loads(Path(a.batch).read_text(encoding='utf-8'))
keys=('base_sha256','checkpoint_sha256','datasets','config_fingerprints','goal','second_goal','instruction',
      'instruction_protocol','chunk_transition','episodes','eval_seed','max_steps','trace_version','device_type',
      'torch','rank','alpha','autocast','record_noise_hash')
if any(s['contract'].get(k)!=b['contract'].get(k) for k in keys):raise ValueError('Contratos escalar y lote distintos')
if not s['contract']['record_noise_hash'] or b['contract'].get('batch',0)<2:raise ValueError('Falta control de ruido o lote real')
if len(s['records'])!=len(b['records']):raise ValueError('Número de escenas distinto')
rows=[]
for x,y in zip(s['records'],b['records']):
 if x['seed']!=y['seed']:raise ValueError('Semillas diferentes')
 hx,hy=x['noise_sha256'],y['noise_sha256'];common=min(len(hx),len(hy));steps=min(len(x['trace']),len(y['trace']))
 maxima={k:0. for k in ('raw_action','action','agent','object','angle','coverage')};phase_mismatches=0
 for u,v in zip(x['trace'][:steps],y['trace'][:steps]):
  for k in maxima:
   q=u[k] if isinstance(u[k],list) else [u[k]];r=v[k] if isinstance(v[k],list) else [v[k]]
   if len(q)!=len(r) or not all(math.isfinite(z) for z in q+r):raise ValueError('Traza incompatible o no finita')
   maxima[k]=max(maxima[k],max(abs(i-j) for i,j in zip(q,r)))
  phase_mismatches+=int(u['phase']!=v['phase'])
 rows.append({'seed':x['seed'],'scalar_success':x['success'],'batch_success':y['success'],
              'scalar_steps':x['steps'],'batch_steps':y['steps'],'noise_prefix_equal':hx[:common]==hy[:common],
              'noise_sequences_equal':hx==hy,'compared_steps':steps,'phase_mismatches':phase_mismatches,'max_abs':maxima})
out={'scope':'Diagnóstico emparejado; no demuestra equivalencia general ni velocidad productiva.',
     'scalar':a.scalar,'batch':a.batch,'rows':rows,
     'scalar_wall_seconds_this_run':s.get('wall_seconds_this_run'),'batch_wall_seconds_this_run':b.get('wall_seconds_this_run'),
     'scalar_cuda_peak_reserved_bytes_this_run':s.get('cuda_peak_reserved_bytes_this_run'),
     'batch_cuda_peak_reserved_bytes_this_run':b.get('cuda_peak_reserved_bytes_this_run'),
     'all_success_equal':all(r['scalar_success']==r['batch_success'] for r in rows),
     'all_steps_equal':all(r['scalar_steps']==r['batch_steps'] for r in rows),
     'all_noise_equal':all(r['noise_sequences_equal'] for r in rows)}
Path(a.out).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps(out,ensure_ascii=False,indent=2))
