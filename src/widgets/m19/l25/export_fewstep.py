"""Reproduce el laboratorio y guarda los parámetros y la evaluación reservada."""
import json
from pathlib import Path

folder=Path('src/widgets/m19/l25');scope={}
for name in ('fewstep_common.py','consistency_train.py','meanflow_train.py','fewstep_evaluate.py'):
    exec(compile((folder/name).read_text(encoding='utf-8'),name,'exec'),scope)
np=scope['np'];data=scope['test_clean'];params=scope['cons_ema']
records=[]
for i in range(21):
    t=np.full((len(data),1),i/20)
    state=scope['state'](data,t)
    guess=scope['consistency'](state,t,params)[0]
    records.append({'t':i/20,'mse':float(np.mean((guess-data)**2)),
                    'max_error':float(np.linalg.norm(guess-data,axis=1).max())})
result={'description':'Destilación de consistencia con maestro rotacional exacto; entrenamiento corto NumPy.',
        'omega':scope['OMEGA'],'centers':scope['CENTERS'].tolist(),'std':.3,'test_seed':2530,
        'training_seed':2510,'parameter_seed':2511,'updates':1600,'batch_size':96,
        'ema_decay':.995,'architecture':'MLP 3-32-32-2 tanh, f(x,t)=x+t*MLP(x,t)',
        'consistency_weights':[p.tolist() for p in params],
        'meanflow_weights':[p.tolist() for p in scope['mean_params']],
        'test_clean':data[:128].tolist(),'records':records,
        'meanflow_1_mse':float(scope['mse'](scope['u_one'])),
        'meanflow_2_mse':float(scope['mse'](scope['u_two']))}
(folder/'fewstep-data.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Exportación lista:',folder/'fewstep-data.json')
