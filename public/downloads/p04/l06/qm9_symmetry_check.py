"""Reevalúa EGNN final y cuantifica simetría sin reentrenar ni ocultar el fallo."""
import argparse
import ast
import copy
import hashlib
import json
from pathlib import Path
import time
import torch
from torch import nn
from torch.nn import functional as F
from torch_geometric.datasets import QM9
from torch_geometric.loader import DataLoader
from torch_geometric.nn import global_mean_pool

torch.set_num_threads(1)
parser=argparse.ArgumentParser();parser.add_argument('--checkpoint',type=Path,required=True);parser.add_argument('--root',type=Path,default=Path.home()/'.cache/oryon/datasets/QM9');parser.add_argument('--output',type=Path,default=Path('qm9-simetria-audit.json'));args=parser.parse_args();source=Path(__file__).with_name('qm9_experiment.py')
checkpoint=args.checkpoint
with checkpoint.open('rb') as stream:checkpoint_sha=hashlib.file_digest(stream,'sha256').hexdigest()
saved=torch.load(checkpoint,map_location='cpu',weights_only=True)
source_sha=hashlib.sha256(source.read_bytes()).hexdigest()
assert saved['script_sha256']==source_sha and saved['device']=='cpu' and 1<=saved['epoch']<=saved['config']['epochs']
assert saved['config']['model']=='egnn' and saved['config']['batch_size']==64 and saved['config']['threads']==1
tree=ast.parse(source.read_text(encoding='utf-8'))
scope={'torch':torch,'nn':nn,'F':F,'global_mean_pool':global_mean_pool}
for name in ('all_edges','Layer','Model'):
    node=next(n for n in tree.body if getattr(n,'name',None)==name)
    exec(compile(ast.Module(body=[node],type_ignores=[]),str(source),'exec'),scope)

root=args.root;processed=root/'processed/data_v3.pt'
original_load=torch.load;mapped=[]
def mmap_load(file,*args,**kwargs):
    name=file if isinstance(file,(str,Path)) else getattr(file,'name',None)
    if name is not None and Path(name).resolve()==processed.resolve():
        kwargs['mmap']=True;mapped.append(str(processed));return original_load(str(processed),*args,**kwargs)
    return original_load(file,*args,**kwargs)
torch.load=mmap_load;dataset=QM9(str(root));torch.load=original_load
assert mapped==[str(processed)] and len(dataset)==130831
order=torch.randperm(len(dataset),generator=torch.Generator().manual_seed(14))
train,valid,test=order[:100000],order[100000:118000],order[118000:]
identity=hashlib.sha256()
for file in sorted(Path(dataset.processed_dir).glob('*.pt')):
    identity.update(file.name.encode())
    with file.open('rb') as stream:identity.update(hashlib.file_digest(stream,'sha256').digest())
for indices in (train,valid,test):identity.update(indices.numpy().tobytes())
assert identity.hexdigest()==saved['identity']
target=dataset.y[:,2].float();mean=target[train].mean();std=target[train].std().clamp_min(1e-12)
model=scope['Model'](saved['config']['hidden'],'egnn');model.load_state_dict(saved['best_model']);model.eval()
loader=DataLoader(dataset[test],batch_size=64,shuffle=False,num_workers=0)
torch.set_rng_state(saved['rng_cpu'].cpu())
start=time.perf_counter();total=0.;count=0
with torch.no_grad():
    for batch in loader:
        out=model(batch.z,batch.pos,batch.batch).view(-1)*std+mean
        total+=float((out-batch.y[:,2]).abs().sum());count+=batch.num_graphs
assert count==12831
test_mae=total/count;test_seconds=time.perf_counter()-start

# Repite literalmente la función original salvo su aserción final para registrar
# el fallo observado sin abortar; el RNG se restauró antes del test de igual modo.
original_sym=next(n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name=='equivariance_test')
original_sym.body=[n for n in original_sym.body if not isinstance(n,ast.Assert)]
scope.update(dataset=dataset,device=torch.device('cpu'))
exec(compile(ast.Module(body=[original_sym],type_ignores=[]),str(source),'exec'),scope)
original_result=scope['equivariance_test'](model)

# Contrato prefijado antes de observar resultados: tres moléculas train, 100
# transformaciones cada una, mitad reflejos; error relativo escalado por
# max(1, max|referencia|), tolerancias 1e-5 float32 y 1e-10 float64.
generator=torch.Generator().manual_seed(20261126)
models={'float32':model,'float64':copy.deepcopy(model).double()}
measures={name:{kind:{'max_abs':0.,'max_scaled_relative':0.} for kind in ('features','coordinates','scalar')} for name in models}
selected=[int(i) for i in train[:3]]
with torch.no_grad():
    for graph_id in selected:
        data=dataset[graph_id];z=data.z;batch=torch.zeros(len(z),dtype=torch.long)
        baseline={}
        for name,m in models.items():
            pos=data.pos.to(torch.float64 if name=='float64' else torch.float32)
            h,p=m.node_states(z,pos,batch);value=m(z,pos,batch)
            baseline[name]=(pos,h,p,value)
        for k in range(100):
            q,_=torch.linalg.qr(torch.randn((3,3),generator=generator,dtype=torch.float64))
            if (torch.linalg.det(q)<0) != bool(k%2):q[:,0]*=-1
            shift=torch.randn((3,),generator=generator,dtype=torch.float64)
            perm=torch.randperm(len(z),generator=generator)
            for name,m in models.items():
                pos,h0,p0,v0=baseline[name];qdev=q.to(pos.dtype);sdev=shift.to(pos.dtype)
                h,p=m.node_states(z[perm],pos[perm]@qdev.T+sdev,batch)
                value=m(z[perm],pos[perm]@qdev.T+sdev,batch)
                for kind,actual,expected in (('features',h,h0[perm]),('coordinates',p,p0[perm]@qdev.T+sdev),('scalar',value,v0)):
                    absolute=float((actual-expected).abs().max());scale=max(1.,float(expected.abs().max()))
                    measure=measures[name][kind]
                    measure['max_abs']=max(measure['max_abs'],absolute)
                    measure['max_scaled_relative']=max(measure['max_scaled_relative'],absolute/scale)
passes={name:all(row['max_scaled_relative'] < (1e-5 if name=='float32' else 1e-10) for row in measures[name].values()) for name in models}
out={'checkpoint_sha256':checkpoint_sha,'script_sha256':source_sha,'identity':identity.hexdigest(),
     'best_epoch':saved['best_epoch'],'last_epoch':saved['epoch'],'valid_mae_eV':saved['best'],
     'test_mae_eV':test_mae,'test_count':count,'test_seconds_excluding_loading':test_seconds,
     'normalization':{'mean':float(mean),'std':float(std)},
     'original_check_without_assertion':original_result,
     'original_absolute_1e-5_pass':all(original_result[k]<1e-5 for k in ('max_feature_error','max_coordinate_error','max_scalar_error')),
     'fixed_train_indices':selected,'transforms_per_molecule':100,'reflections_per_molecule':50,
     'scaled_relative_definition':'max_abs_error / max(1,max_abs_expected) por transformación',
     'thresholds_predeclared':{'float32_scaled_relative':1e-5,'float64_scaled_relative':1e-10},
     'precision_checks':measures,'precision_checks_pass':passes,
     'note':'No se reentrena. Se conserva el fallo absoluto original y se informa aparte el control relativo y en doble precisión.'}
args.output.write_text(json.dumps(out,indent=2,ensure_ascii=False),encoding='utf-8')
print(json.dumps(out,ensure_ascii=False),flush=True)
