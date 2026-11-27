"""Candidato de despliegue por lotes; exige cotejo real con evaluador escalar.

Cada escena conserva generador, entorno, fase y cola de acciones independientes.
Se escriben resultados al terminar grupos completos para poder reanudarlos.
"""
import argparse,hashlib,json,time
from pathlib import Path
import numpy as np
import torch

IMAGE_KEY='observation.images.camera1'

def run_group(model,task_factory,seeds,goal,second_goal,instruction,device,max_steps=None,record_noise_hash=False):
    tasks=[task_factory(goal) for _ in seeds]
    generators=[torch.Generator(device=device).manual_seed(seed) for seed in seeds]
    pending=[[] for _ in seeds];phases=[0]*len(seeds);records=[None]*len(seeds)
    traces=[[] for _ in seeds];noise_hashes=[[] for _ in seeds];clipped=[0]*len(seeds);components=[0]*len(seeds);times=[]
    for task,seed in zip(tasks,seeds):task.goal=goal;task.reiniciar(seed)
    model.reset()
    if hasattr(model,'_queues') and set(model._queues)!={'action'}:
        raise ValueError('Esta ruta solo admite el contrato sin historial de observación')
    try:
        horizon=min(task.pasos_max for task in tasks)
        if max_steps is not None:horizon=min(horizon,max_steps)
        for step in range(horizon):
            need=[i for i in range(len(seeds)) if records[i] is None and not pending[i]]
            if need:
                obs=[tasks[i].observar(True) for i in need]
                images=np.stack([x['observation.image'].transpose(2,0,1) for x in obs]).copy()
                states=np.stack([x['observation.state'] for x in obs]).copy()
                batch={IMAGE_KEY:torch.as_tensor(images,device=device,dtype=torch.float32)/255,
                       'observation.state':torch.as_tensor(states,device=device,dtype=torch.float32),
                       'task':[instruction for _ in need]}
                pieces=[torch.randn((1,16,32),generator=generators[i],device=device) for i in need]
                if record_noise_hash:
                    for i,piece in zip(need,pieces):noise_hashes[i].append(hashlib.sha256(piece.detach().cpu().numpy().tobytes()).hexdigest())
                noise=torch.cat(pieces,dim=0)
                if device.type=='cuda':torch.cuda.synchronize(device)
                before=time.perf_counter()
                with torch.no_grad():samples=model.predict_action_chunk(batch,noise=noise).float().cpu().numpy()
                if device.type=='cuda':torch.cuda.synchronize(device)
                times.append(time.perf_counter()-before)
                if samples.shape!=(len(need),16,2) or not np.isfinite(samples).all():raise ValueError('Salida de lote inválida')
                for j,i in enumerate(need):pending[i]=list(samples[j,:8])
            for i,task in enumerate(tasks):
                if records[i] is not None:continue
                raw=pending[i].pop(0);action=np.clip(raw,0,512)
                clipped[i]+=int(np.count_nonzero(raw!=action));components[i]+=len(raw)
                applied,_,ok,_=task.actuar(action);pose=task.env.pose()
                traces[i].append({'raw_action':raw.tolist(),'action':np.asarray(applied).tolist(),
                    'agent':(task.env.agente()*1000).tolist(),'object':(pose[:2]*1000).tolist(),
                    'angle':float(pose[2]),'coverage':task.coverage(),'phase':phases[i]})
                if ok:
                    if phases[i]==0 and second_goal:phases[i]=1;task.goal=second_goal
                    else:phases[i]=2
                if phases[i]==2:
                    records[i]={'seed':seeds[i],'success':True,'steps':step+1,'trace':traces[i]}
            if all(r is not None for r in records):break
        for i,r in enumerate(records):
            if r is None:records[i]={'seed':seeds[i],'success':False,'steps':horizon,'trace':traces[i]}
            if record_noise_hash:records[i]['noise_sha256']=noise_hashes[i]
        return records,times,sum(clipped),sum(components)
    finally:
        for task in tasks:
            if getattr(task.env,'renderer',None):task.env.renderer.close()

def main():
    from language_tasks import LanguageTask
    from p13_pusht import wilson
    from smolvla_adapter import training_stats
    from train_smolvla_lora import construct,config_fingerprints
    from lora_utils import matching_fingerprints
    from portable_checkpoint import load_trained_checkpoint
    from window_data import load_episodes
    from training_resume import dataset_fingerprints
    p=argparse.ArgumentParser();p.add_argument('--blue',required=True);p.add_argument('--orange',required=True)
    p.add_argument('--base',required=True);p.add_argument('--backbone',required=True);p.add_argument('--checkpoint')
    p.add_argument('--out',required=True);p.add_argument('--goal',choices=['azul','naranja'],required=True)
    p.add_argument('--second-goal',choices=['azul','naranja']);p.add_argument('--instruction',required=True)
    p.add_argument('--episodes',type=int,default=100);p.add_argument('--eval-seed',type=int,default=70000)
    p.add_argument('--batch',type=int,default=4);p.add_argument('--max-steps',type=int)
    p.add_argument('--record-noise-hash',action='store_true',help='Registra huellas de ruido por fragmento para controles de paridad')
    p.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--rank',type=int,default=8);p.add_argument('--alpha',type=float,default=16)
    a=p.parse_args()
    if a.episodes<1 or a.batch<1 or a.second_goal==a.goal or (a.max_steps is not None and a.max_steps<1):p.error('Parámetros inválidos')
    started=time.perf_counter();device=torch.device(a.device);groups=[]
    if device.type=='cuda':torch.cuda.reset_peak_memory_stats(device)
    for path in (a.blue,a.orange):
        info,episodes=load_episodes(path,'observation.image');lo,hi=map(int,info['splits']['train'].split(':'));groups.append(episodes[lo:hi])
    stats=training_stats(groups)
    with (Path(a.base)/'model.safetensors').open('rb') as f:base_hash=hashlib.file_digest(f,'sha256').hexdigest()
    checkpoint_hash=None;trained=None;datasets=dataset_fingerprints([a.blue,a.orange]);configs=config_fingerprints(a.base,a.backbone)
    if a.checkpoint:
        with Path(a.checkpoint).open('rb') as f:checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
        trained=load_trained_checkpoint(a.checkpoint);c=trained['contract']
        if (c['base_sha256']!=base_hash or c['rank']!=a.rank or c['alpha']!=a.alpha or
            not matching_fingerprints(c['datasets'],datasets) or not matching_fingerprints(c['config_fingerprints'],configs)):
            raise ValueError('Checkpoint o datos incompatibles')
        for key in stats:
            for measure in stats[key]:
                if not np.array_equal(stats[key][measure],trained['stats'][key][measure]):raise ValueError('Estadísticas diferentes')
    model,names,heads=construct(a.base,a.backbone,stats,a.rank,a.alpha)
    if trained is not None:
        if names!=trained['contract']['lora_targets'] or heads!=tuple(trained['contract']['trainable_heads']):raise ValueError('Adaptadores incompatibles')
        params={n:p for n,p in model.named_parameters() if p.requires_grad}
        if set(params)!=set(trained['trainable']):raise ValueError('Lista de pesos incompatible')
        with torch.no_grad():
            for name,param in params.items():param.copy_(trained['trainable'][name])
    model=model.to(device).eval()
    contract={'base_sha256':base_hash,'checkpoint_sha256':checkpoint_hash,'datasets':datasets,'config_fingerprints':configs,
              'goal':a.goal,'second_goal':a.second_goal,'instruction':a.instruction,'instruction_protocol':'fixed_for_episode',
              'chunk_transition':'finish_pending_before_replanning','episodes':a.episodes,'eval_seed':a.eval_seed,
              'max_steps':a.max_steps,'trace_version':2,'record_noise_hash':a.record_noise_hash,'autocast':False,
              'device_type':device.type,'torch':torch.__version__,
              'rank':a.rank,'alpha':a.alpha,'batch':a.batch,'rng':'separate_generator_per_scene'}
    out=Path(a.out);partial=Path(str(out)+'.partial');pause=Path(str(out)+'.pause')
    records=[];times=[];clipped=0;components=0
    if partial.exists():
        data=json.loads(partial.read_text(encoding='utf-8'))
        if data['contract']!=contract:raise ValueError('Contrato parcial distinto')
        records,times,clipped,components=data['records'],data['times'],data['clipped'],data['components']
        if [r['seed'] for r in records]!=list(range(a.eval_seed,a.eval_seed+len(records))):raise ValueError('Semillas parciales incompatibles')
    while len(records)<a.episodes:
        seeds=list(range(a.eval_seed+len(records),a.eval_seed+min(a.episodes,len(records)+a.batch)))
        group,elapsed,clip,count=run_group(model,LanguageTask,seeds,a.goal,a.second_goal,a.instruction,device,a.max_steps,a.record_noise_hash)
        records.extend(group);times.extend(elapsed);clipped+=clip;components+=count
        tmp=Path(str(partial)+'.tmp');tmp.write_text(json.dumps({'contract':contract,'records':records,'times':times,
            'clipped':clipped,'components':components}),encoding='utf-8');tmp.replace(partial)
        print('Escenas completadas',len(records),'/',a.episodes,flush=True)
        if pause.exists():pause.unlink();print('Pausa segura tras grupo',flush=True);return
    k=sum(r['success'] for r in records);lo,hi=wilson(k,len(records))
    result={'contract':contract,'successes':k,'episodes':len(records),'wilson95':[max(0.,lo),min(1.,hi)],
            'batch_inference_ms_median':float(np.median(times)*1000),'fraction_clipped_components':clipped/components,
            'wall_seconds_this_run':time.perf_counter()-started,
            'cuda_peak_allocated_bytes_this_run':torch.cuda.max_memory_allocated(device) if device.type=='cuda' else None,
            'cuda_peak_reserved_bytes_this_run':torch.cuda.max_memory_reserved(device) if device.type=='cuda' else None,'records':records}
    temp=Path(str(out)+'.tmp');temp.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8');temp.replace(out);partial.unlink(missing_ok=True)

if __name__=='__main__':main()
