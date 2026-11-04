"""Reproduce las celdas y exporta muestras y métricas del interactivo."""
import json
from pathlib import Path
folder=Path('src/widgets/m19/l27');scope={}
for name in ('empirical_core.py','empirical_sample.py','network_train.py','network_200.py','network_2000.py','network_sample.py'):
    exec(compile((folder/name).read_text(encoding='utf-8'),name,'exec'),scope)
np=scope['np'];train=scope['train_pool'];test=scope['test_data'];nearest=scope['nearest']
models={}
for n in (20,200,2000):
    output=scope['network_outputs'][n];params=scope[f'model{n}']
    models[str(n)]={'samples':output.tolist(),
                    'test_mse':scope['denoise_test'](params,test,2721),
                    'median_distance':float(np.median(nearest(output,train[:n]))),
                    'weights':[p.tolist() for p in params]}
result={'description':'Ejecución corta reproducible de denoiser empírico y redes 2D; no demuestra una transición universal.',
        'train_seed':2701,'test_seed':2702,'sample_seed':2703,'network_seeds':[2711,2712,2713],
        'architecture':'3-32-32-2 tanh; salida x+σ·MLP(x,log σ/2)',
        'train':train.tolist(),'test':test.tolist(),'empirical_initial':scope['emp_start'].tolist(),
        'empirical':{k:{'samples':v.tolist(),'median_distance':float(np.median(nearest(v,train[:20])))}
                     for k,v in scope['empirical_results'].items()},
        'smooth':{'samples':scope['smoothed'].tolist(),'median_distance':float(np.median(nearest(scope['smoothed'],train[:20])))},
        'local':{'samples':scope['local'].tolist(),'median_distance':float(np.median(nearest(scope['local'],train[:20])))},
        'models':models,'sample_count':scope['n_samples'],'sigma_max':scope['sigma_max'],
        'network_sigma_min':.05,'network_steps':150,'empirical_steps':400}
(folder/'empirical-experiment.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Exportación real:',folder/'empirical-experiment.json')
