"""Reproduce acciones reales con iluminación variada y guarda nuevas imágenes."""
import argparse
import json
from pathlib import Path
import numpy as np
from p13_pusht import TareaEmpujeT, leer_lerobot
from p13_collector import grabar, EscritorLeRobot


class LightTask(TareaEmpujeT):
    def __init__(self):
        super().__init__()
        self.base_light = self.env.model.light_diffuse.copy()

    def reiniciar(self, seed):
        super().reiniciar(seed)
        self.light_scale = float(np.random.default_rng(seed + 2000000).uniform(.5, 1.2))
        self.env.model.light_diffuse[:] = self.base_light * self.light_scale


p=argparse.ArgumentParser(); p.add_argument('--source',required=True); p.add_argument('--out',required=True)
p.add_argument('--count',type=int,default=100); args=p.parse_args()
info,_,episodes,metadata=leer_lerobot(args.source)
a,b=map(int,info['splits']['train'].split(':'))
if args.count<1 or args.count>b-a: raise ValueError('Número de episodios inválido')
task=LightTask(); writer=EscritorLeRobot(args.out,task); max_error=0.
for ep,meta in zip(episodes[a:a+args.count],metadata[a:a+args.count]):
    actions=ep['action']; seed=meta['semilla']
    new=grabar(task,seed,lambda _task,t:actions[t] if t<len(actions) else None, 'programado_luz_variable')
    if len(new['datos']['action']) != len(actions) or not new['meta']['exito']:
        raise ValueError(f'La reproducción cambió longitud o éxito en semilla {seed}')
    for key in ('observation.state','observation.environment_state'):
        error=float(np.max(np.abs(new['datos'][key].astype('float32')-ep[key])))
        max_error=max(max_error,error)
    if max_error != 0:
        raise ValueError(f'La física no reprodujo los estados: error máximo {max_error}')
    new['meta']['light_scale']=task.light_scale
    writer.anadir(new)
    print('episodio',len(writer.episodios),'semilla',seed,'escala',round(task.light_scale,3),flush=True)
writer.cerrar(n_entrenamiento=args.count)
Path(args.out,'meta','protocolo_luz.json').write_text(json.dumps({'source':str(Path(args.source).resolve()),
    'count':args.count,'range':[.5,1.2], 'max_state_error':max_error},indent=2),encoding='utf-8')
print('Error máximo de estado',max_error,flush=True)
