"""Evaluación emparejada de órdenes literales, paráfrasis y secuencias fijas."""
import argparse,hashlib,json,math,os,subprocess,sys
from pathlib import Path

CASES=(
 ('literal-azul','azul',None,'Empuja la T hasta la meta azul'),
 ('literal-naranja','naranja',None,'Empuja la T hasta la meta naranja'),
 ('parafrasis-azul','azul',None,'Lleva la T al objetivo azul'),
 ('parafrasis-naranja','naranja',None,'Lleva la T al objetivo naranja'),
 ('secuencia-azul-naranja','azul','naranja','Primero empuja la T a la meta azul y después a la naranja'),
 ('secuencia-naranja-azul','naranja','azul','Primero empuja la T a la meta naranja y después a la azul'),
)
p=argparse.ArgumentParser()
p.add_argument('--blue',required=True);p.add_argument('--orange',required=True)
p.add_argument('--base',required=True);p.add_argument('--backbone',required=True)
p.add_argument('--vla-script',required=True);p.add_argument('--specialist-script',required=True)
p.add_argument('--vla-batch-script');p.add_argument('--vla-batch',type=int,default=1,
    help='Candidato por lotes; úsalo solo después de cotejarlo con el escalar')
p.add_argument('--lora-checkpoint');p.add_argument('--specialist-checkpoint')
p.add_argument('--models',nargs='+',choices=['base','lora','specialist'],default=['base','lora','specialist'])
p.add_argument('--device',choices=['cpu','cuda'],default='cuda');p.add_argument('--out',required=True)
p.add_argument('--episodes',type=int,default=100);p.add_argument('--eval-seed',type=int,default=70000)
a=p.parse_args()
if a.episodes<1 or a.vla_batch<1:p.error('Los conteos deben ser positivos')
if a.vla_batch>1 and not a.vla_batch_script:p.error('Falta el evaluador por lotes')
if 'lora' in a.models and not a.lora_checkpoint:p.error('Falta checkpoint LoRA')
if 'specialist' in a.models and not a.specialist_checkpoint:p.error('Falta checkpoint especializado')
out=Path(a.out).resolve();out.mkdir(parents=True,exist_ok=True)
def sha(path):
 with Path(path).open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
base_sha=sha(Path(a.base)/'model.safetensors')
datasets={}
for directory in (a.blue,a.orange):
 root=Path(directory).resolve()
 for f in sorted(root.rglob('*')):
  if f.is_file() and (f.suffix=='.parquet' or f.name in ('info.json','atlas_procedencia.jsonl')):
   datasets[str(f)]=sha(f)
if not datasets:raise ValueError('Faltan datos de tareas')
configs=[Path(a.base)/'config.json',*sorted(Path(a.backbone).glob('*.json'))]
if len(configs)<2:raise ValueError('Faltan configuración o tokenizador')
config_hashes={str(f.resolve()):sha(f) for f in configs}
for model in a.models:
 ck=a.lora_checkpoint if model=='lora' else a.specialist_checkpoint if model=='specialist' else None
 ck_sha=sha(ck) if ck else None
 for name,goal,second,instruction in CASES:
  result=out/f'{model}-{name}.json'
  if result.exists():
   data=json.loads(result.read_text(encoding='utf-8'));c=data['contract'];records=data['records']
   expected={'goal':goal,'second_goal':second,'instruction':instruction,'device_type':a.device,
             'eval_seed':a.eval_seed,'episodes':a.episodes,'instruction_protocol':'fixed_for_episode',
             'chunk_transition':'finish_pending_before_replanning','checkpoint_sha256':ck_sha,'max_steps':None,'trace_version':2}
   if model!='specialist':
    expected.update({'base_sha256':base_sha,'max_steps':None,'datasets':datasets,'config_fingerprints':config_hashes,
                     'autocast':False,'record_noise_hash':False})
    if a.vla_batch>1:expected.update({'batch':a.vla_batch,'rng':'separate_generator_per_scene'})
   else:expected.update({'shape':'t','evaluation_seeds':list(range(a.eval_seed,a.eval_seed+a.episodes))})
   if (any(k not in c or c[k]!=v for k,v in expected.items()) or len(records)!=a.episodes or
       (model!='specialist' and a.vla_batch==1 and 'batch' in c) or
       [r['seed'] for r in records]!=list(range(a.eval_seed,a.eval_seed+a.episodes)) or
       data['successes']!=sum(r['success'] for r in records) or
       any(len(r['trace'])!=r['steps'] or any(len(t.get('action',[]))!=2 or
           not all(math.isfinite(x) for x in t['action']) for t in r['trace']) for r in records)):
    raise ValueError(f'Resultado incompatible: {result}')
   print('Reutilizado',result.name,flush=True);continue
  common=['--device',a.device,'--episodes',str(a.episodes),'--eval-seed',str(a.eval_seed),
          '--goal',goal,'--instruction',instruction]
  if second:common+=['--second-goal',second]
  if model=='specialist':
   cmd=[sys.executable,'-u',str(Path(a.specialist_script).resolve()),'eval','--out',str(Path(ck).resolve()),'--result',str(result),*common]
  else:
   script=a.vla_batch_script if a.vla_batch>1 else a.vla_script
   cmd=[sys.executable,'-u',str(Path(script).resolve()),'--blue',a.blue,'--orange',a.orange,
        '--base',a.base,'--backbone',a.backbone,'--out',str(result),*common]
   if a.vla_batch>1:cmd+=['--batch',str(a.vla_batch)]
   if ck:cmd+=['--checkpoint',str(Path(ck).resolve())]
  print('Iniciado',result.name,flush=True)
  with Path(str(result)+'.log').open('a',encoding='utf-8') as log:
   subprocess.run(cmd,stdout=log,stderr=subprocess.STDOUT,env=os.environ,check=True)
  if not result.exists():print('Pausa segura',result.name,flush=True);sys.exit(0)
  print('Finalizado',result.name,flush=True)
