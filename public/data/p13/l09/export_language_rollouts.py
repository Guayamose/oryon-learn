"""Exporta la batería completa para la figura, sin inventar episodios ausentes."""
import argparse,hashlib,json,math
from pathlib import Path

CASES=('literal-azul','literal-naranja','parafrasis-azul','parafrasis-naranja',
       'secuencia-azul-naranja','secuencia-naranja-azul')
MODELS={'base':'SmolVLA base','lora':'SmolVLA ajustado','specialist':'Difusión textual'}
GOALS={'literal-azul':('azul',None),'literal-naranja':('naranja',None),
       'parafrasis-azul':('azul',None),'parafrasis-naranja':('naranja',None),
       'secuencia-azul-naranja':('azul','naranja'),'secuencia-naranja-azul':('naranja','azul')}
INSTRUCTIONS={'literal-azul':'Empuja la T hasta la meta azul','literal-naranja':'Empuja la T hasta la meta naranja',
              'parafrasis-azul':'Lleva la T al objetivo azul','parafrasis-naranja':'Lleva la T al objetivo naranja',
              'secuencia-azul-naranja':'Primero empuja la T a la meta azul y después a la naranja',
              'secuencia-naranja-azul':'Primero empuja la T a la meta naranja y después a la azul'}
p=argparse.ArgumentParser();p.add_argument('--results',required=True);p.add_argument('--out',required=True)
p.add_argument('--examples',nargs='+',type=int,default=[70000,70001,70002]);a=p.parse_args()
if not a.examples or len(a.examples)!=len(set(a.examples)) or any(s not in range(70000,70100) for s in a.examples):
 p.error('Las escenas de ejemplo deben ser distintas y pertenecer al test')
root=Path(a.results);episodes=[];statistics=[];checkpoint_by_model={};backend=None;torch_version=None;instructions={};base_sha=None;actor_batch=None;actor_data=None;actor_configs=None
for model,label in MODELS.items():
 for case in CASES:
  path=root/f'{model}-{case}.json'
  if not path.is_file():raise FileNotFoundError(f'Falta evaluación final {path}')
  raw=path.read_bytes();data=json.loads(raw);c=data['contract'];records=data['records'];instruction=c['instruction']
  if (c['episodes']!=100 or c['eval_seed']!=70000 or c['max_steps'] is not None or c['trace_version']!=2 or
      c['instruction_protocol']!='fixed_for_episode' or c['chunk_transition']!='finish_pending_before_replanning' or
      (c['goal'],c['second_goal'])!=GOALS[case] or instruction!=INSTRUCTIONS[case] or
      len(records)!=100 or [r['seed'] for r in records]!=list(range(70000,70100)) or
      data['successes']!=sum(r['success'] for r in records)):
   raise ValueError(f'Contrato o conteos incompatibles: {path}')
  if backend is None:backend=c['device_type']
  if c['device_type']!=backend:raise ValueError('Backends de evaluación mezclados')
  if model=='specialist' and (c['shape']!='t' or c['evaluation_seeds']!=list(range(70000,70100))):
   raise ValueError('Geometría o semillas del especialista incompatibles')
  if torch_version is None:torch_version=c['torch']
  if c['torch']!=torch_version:raise ValueError('Versiones Torch mezcladas')
  ck=c['checkpoint_sha256']
  if (model=='base')!=(ck is None):raise ValueError(f'Checkpoint incorrecto para {model}')
  if model!='specialist':
   if base_sha is None:base_sha=c['base_sha256']
   if c['base_sha256']!=base_sha:raise ValueError('Cambió la base VLA')
   if c['autocast'] is not False or c['record_noise_hash'] is not False:raise ValueError('Precisión o modo diagnóstico inesperados')
   if actor_batch is None:actor_batch=c.get('batch',1);actor_data=c['datasets'];actor_configs=c['config_fingerprints']
   if c.get('batch',1)!=actor_batch or c['datasets']!=actor_data or c['config_fingerprints']!=actor_configs:
    raise ValueError('Batch, datos o configuración distintos entre actores')
  if model in checkpoint_by_model and checkpoint_by_model[model]!=ck:raise ValueError(f'Cambió el checkpoint de {model}')
  checkpoint_by_model[model]=ck
  if case in instructions and instructions[case]!=instruction:raise ValueError(f'Cambió la instrucción {case}')
  instructions[case]=instruction
  k=data['successes'];n=100;z=1.96;den=1+z*z/n
  center=(k/n+z*z/(2*n))/den;half=z*math.sqrt((k/n)*(1-k/n)/n+z*z/(4*n*n))/den
  interval=[max(0.,center-half),min(1.,center+half)]
  if any(abs(x-y)>1e-8 for x,y in zip(interval,data['wilson95'])):raise ValueError(f'Wilson incompatible: {path}')
  for r in records:
   trace=r['trace']
   if len(trace)!=r['steps'] or any(len(t.get('action',[]))!=2 or
       not all(math.isfinite(x) for x in t['action']+t['agent']+t['object']+[t['angle'],t['coverage']]) or
       not 0<=t['coverage']<=1 for t in trace):raise ValueError(f'Traza incompleta: {path}')
   if r['seed'] in a.examples:
    frames=[{'agent':t['agent'],'object':t['object'],'angle':t['angle'],'coverage':t['coverage'],'phase':t['phase']} for t in trace]
    episodes.append({'model':label,'instruction':instruction,'seed':r['seed'],'success':r['success'],'frames':frames})
  statistics.append({'model':label,'instruction':instruction,'successes':k,'total':n,'wilson95':interval,
                     'success_by_seed':[int(r['success']) for r in records],
                     'source_sha256':hashlib.sha256(raw).hexdigest(),'checkpoint_sha256':ck})
if len(set(instructions.values()))!=len(CASES):raise ValueError('Las instrucciones no son distintas')
out={'backend':backend,'torch':torch_version,'actor_batch':actor_batch,'evaluation_seeds':[70000,70099],'example_seeds':a.examples,
     'episodes':episodes,'statistics':statistics}
Path(a.out).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Batería completa exportada:',len(statistics),'condiciones y',len(episodes),'ejemplos')
