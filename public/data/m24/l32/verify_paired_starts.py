"""Verifica y selecciona escenas que se reinician igual con piezas T y L."""
import argparse,json,sys
from pathlib import Path
import numpy as np
for folder in ('public/data/m24/l32','public/data/p13/l02','public/data/p13/l09'):
 sys.path.insert(0,str(Path(folder).resolve()))
p=argparse.ArgumentParser();p.add_argument('--condition',choices=['id','new-l','compare'],required=True);p.add_argument('--output',required=True)
p.add_argument('--id-starts');p.add_argument('--l-starts');args=p.parse_args();out=Path(args.output)
if args.condition=='compare':
 if not args.id_starts or not args.l_starts:p.error('compare requiere --id-starts y --l-starts')
 a=json.loads(Path(args.id_starts).read_text(encoding='utf8'));b=json.loads(Path(args.l_starts).read_text(encoding='utf8'))
 if [r['seed'] for r in a]!=list(range(70000,70100)) or [r['seed'] for r in b]!=list(range(70000,70100)):raise ValueError('Lista de semillas inesperada')
 shared=[x['seed'] for x,y in zip(a,b) if x['qpos']==y['qpos']]
 if len(shared)<50:raise ValueError('Menos de 50 escenas compatibles')
 out.write_text(json.dumps(shared[:50],indent=2),encoding='utf8');print('Compatibles',len(shared),'de 100; seleccionadas 50')
else:
 from language_tasks import LanguageTask
 if args.condition=='new-l':
  from new_object import install_l_object
  install_l_object()
 tasks={g:LanguageTask(g) for g in ('azul','naranja')};records=[]
 for seed in range(70000,70100):
  states=[]
  for task in tasks.values():
   task.reiniciar(seed);states.append(task.env.data.qpos.tolist())
   if task.coverage()>=.5:raise ValueError('Reset demasiado cerca de la meta')
  if not np.array_equal(states[0],states[1]):raise ValueError('Metas no emparejadas')
  records.append({'seed':seed,'qpos':states[0]})
 out.write_text(json.dumps(records,indent=2),encoding='utf8');print(args.condition,len(records),'reinicios registrados')
