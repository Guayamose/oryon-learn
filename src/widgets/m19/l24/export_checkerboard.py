"""Entrenamiento corto real y exportación para la figura de reflow."""
import json
from pathlib import Path

folder=Path('src/widgets/m19/l24')
scope={}
exec(compile((folder/'ot_common.py').read_text(encoding='utf-8'),'ot_common.py','exec'),scope)
np=scope['np']

def checkerboard(rng,n):
    cells=np.array([(i,j) for i in range(4) for j in range(4) if (i+j)%2==0])
    return cells[rng.integers(0,len(cells),n)]-2+rng.random((n,2))

scope['target']=checkerboard
train,solve,w1=scope['train'],scope['solve'],scope['sliced_w1']
model0,loss0=train('independent',2440)
z1=np.random.default_rng(2441).normal(size=(1024,2)); y1=solve(model0,z1,32,method='midpoint')
model1,loss1=train('independent',2442,pairs=(z1,y1))
z2=np.random.default_rng(2443).normal(size=(1024,2)); y2=solve(model1,z2,32,method='midpoint')
model2,loss2=train('independent',2444,pairs=(z2,y2))
initial=np.random.default_rng(2445).normal(size=(256,2)); ref=checkerboard(np.random.default_rng(2446),256)
records=[]
for r,(model,loss) in enumerate(zip((model0,model1,model2),(loss0,loss1,loss2))):
    endpoint,path=solve(model,initial,32,method='midpoint',track=True)
    times=np.arange(33)[:,None,None]/32
    chord=(1-times)*initial[None,:,:]+times*endpoint[None,:,:]
    curvature=float(np.sqrt(np.mean(np.sum((path-chord)**2,axis=2))))
    cases={}
    for steps in (1,2,5,50):
        result=solve(model,initial,steps,method='euler')
        cases[str(steps)]={'nfe':steps,'sliced_w1':float(w1(result,ref)),
                           'samples':result.tolist()}
    records.append({'round':r,'weights':[p.tolist() for p in model],'losses_50':loss,
                    'midpoint_trajectory':path[:,:64,:].tolist(),'curvature_rms':curvature,
                    'midpoint_nfe':64,'midpoint_sliced_w1':float(w1(endpoint,ref)),
                    'euler':cases})
    print(f'reflow {r}: curvatura={curvature:.6f}; W1 Euler 1={cases["1"]["sliced_w1"]:.6f}; '
          f'midpoint64={records[-1]["midpoint_sliced_w1"]:.6f}')
data={'description':'Tres redes entrenadas sobre tablero uniforme o pares del modelo previo; ejecución corta.',
      'target':'ocho celdas de paridad par en tablero 4x4 de [-2,2]², uniforme dentro de cada celda',
      'architecture':'MLP 3-32-32-2, tanh, entrada [x,y,2t-1]',
      'training_steps':350,'batch_size':32,'time_convention':'ruido t=0, datos t=1',
      'train_seed':2440,'reflow_pair_seeds':[2441,2443],'reflow_train_seeds':[2442,2444],
      'evaluation_initial_seed':2445,'evaluation_target_seed':2446,
      'reflow_pairs':1024,'teacher_method':'punto medio 32 pasos, 64 NFE',
      'evaluation_count':256,'display_path_count':64,'projection_count':32,
      'initial':initial.tolist(),'target_samples':ref.tolist(),'records':records}
(folder/'checkerboard-reflow.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('Artefacto escrito en',folder/'checkerboard-reflow.json')
