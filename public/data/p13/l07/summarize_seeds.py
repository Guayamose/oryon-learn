"""Resume tres entrenamientos y 100 escenas pareadas sin mezclar sus réplicas."""
import argparse,hashlib,json
from pathlib import Path
import numpy as np

def weights_fingerprint(weights):
    h=hashlib.sha256()
    for name,tensor in sorted(weights.items()):
        x=tensor.detach().cpu().contiguous();h.update((name+'|'+str(x.dtype)+'|'+str(tuple(x.shape))+'\n').encode())
        h.update(x.numpy().tobytes())
    return h.hexdigest()

def main():
    p=argparse.ArgumentParser();p.add_argument('--results',nargs=3,required=True)
    p.add_argument('--checkpoints',nargs=3,required=True);p.add_argument('--portable-manifests',nargs=3)
    p.add_argument('--out',required=True);args=p.parse_args()
    rows=[];seeds=set();training_contract=None;backend=None
    manifests=args.portable_manifests or [None,None,None]
    for result,checkpoint,manifest_path in zip(args.results,args.checkpoints,manifests):
        path=Path(result);data=json.loads(path.read_text(encoding='utf8'));c=data['contract'];weights=Path(checkpoint)
        digest=hashlib.sha256(weights.read_bytes()).hexdigest()
        if c['condition']!='id' or c['episodes']!=100 or c['eval_seed']!=20000 or c['execute']!=8 or c['ddim_steps']!=10:
            raise ValueError(f'Contrato de evaluación incompatible: {path}')
        records=data['records'];ids=[r['seed'] for r in records]
        if ids!=list(range(20000,20100)):raise ValueError(f'Escenas incompletas o desordenadas: {path}')
        import torch
        ck=torch.load(weights,map_location='cpu',weights_only=False);seed=int(ck['seed']);seeds.add(seed)
        if digest!=c['checkpoint_sha256']:
            if manifest_path is None:raise ValueError(f'Hash de checkpoint distinto: {checkpoint}')
            manifest=json.loads(Path(manifest_path).read_text(encoding='utf8'))
            if (manifest['sha256']!=digest or manifest['original_checkpoint_sha256']!=c['checkpoint_sha256'] or
                manifest['contract']!=ck['contract'] or manifest['weights_sha256_canonical']!=weights_fingerprint(ck['weights'])):
                raise ValueError(f'Procedencia portable incompatible: {checkpoint}')
        if ck['steps']!=10000 or ck['train_episodes']!=200 or ck['horizon']!=16 or ck['contract']['batch']!=64:
            raise ValueError(f'Entrenamiento incompatible: {checkpoint}')
        comparable={k:v for k,v in ck['contract'].items() if k!='seed'}
        if training_contract is None:training_contract=comparable
        elif training_contract!=comparable:raise ValueError('Contratos de entrenamiento distintos aparte de la semilla')
        current_backend=(c.get('device_type'),c.get('torch'))
        if None in current_backend:raise ValueError('Evaluación sin backend explícito')
        if backend is None:backend=current_backend
        elif backend!=current_backend:raise ValueError('Backends de evaluación distintos')
        coverage=np.array([r['coverage'] for r in records],dtype=float)
        if not np.isfinite(coverage).all() or np.any((coverage<0)|(coverage>1)):raise ValueError('Cobertura inválida')
        k=sum(bool(r['success']) for r in records)
        if k!=data['successes'] or abs(float(coverage.mean())-data['mean_final_coverage'])>1e-10:raise ValueError('Resumen no coincide con episodios')
        rows.append({'training_seed':seed,'checkpoint_sha256':digest,'result_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
                     'successes':k,'episodes':100,'wilson95':data['wilson95'],'mean_final_coverage':float(coverage.mean()),
                     'coverage_bootstrap95':data['coverage_bootstrap95'],'model_latency_ms_median':data['model_latency_ms_median'],
                     'control_cycle_ms_p95':data['control_cycle_ms_p95'],'cycles_within_100ms':data['cycles_within_100ms']})
    if seeds!={0,1,2}:raise ValueError('Se requieren semillas de entrenamiento 0, 1 y 2')
    rows.sort(key=lambda x:x['training_seed'])
    output={'rows':rows,'note':'Cada fila es una red; las 100 escenas se repiten entre filas. Los intervalos de episodios no miden variación de entrenamiento.'}
    Path(args.out).write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8');print('Tres semillas verificadas')

if __name__=='__main__':main()
