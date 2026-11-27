"""Comparación de implementación ACT de LeRobot 0.3.3 sobre datos de l01."""
import argparse
import hashlib
import json
import signal
import time
from pathlib import Path
import numpy as np
import torch
from lerobot.configs.types import FeatureType, NormalizationMode, PolicyFeature
from lerobot.policies.act.configuration_act import ACTConfig
from lerobot.policies.act.modeling_act import ACTPolicy
from window_data import load_episodes, image_at
from training_resume import dataset_fingerprints, save_resume, restore_resume
from p13_pusht import wilson


def build(task, chunk, ensemble, stats):
    aloha = task != 'empuje_t'
    dim = 14 if aloha else 2
    image_key = 'observation.images.top' if aloha else 'observation.image'
    image_shape = (3, 120, 160) if aloha else (3, 96, 96)
    cfg = ACTConfig(input_features={'observation.state':PolicyFeature(type=FeatureType.STATE, shape=(dim,)),
                                    image_key:PolicyFeature(type=FeatureType.VISUAL, shape=image_shape)},
                    output_features={'action':PolicyFeature(type=FeatureType.ACTION, shape=(dim,))},
                    chunk_size=chunk, n_action_steps=1 if ensemble else chunk,
                    temporal_ensemble_coeff=.01 if ensemble else None,
                    normalization_mapping={'VISUAL':NormalizationMode.IDENTITY,'STATE':NormalizationMode.MEAN_STD,
                                           'ACTION':NormalizationMode.MEAN_STD},
                    pretrained_backbone_weights=None, dim_model=128, n_heads=4, dim_feedforward=512,
                    n_encoder_layers=2, n_decoder_layers=1, n_vae_encoder_layers=2, latent_dim=16,
                    kl_weight=.1, dropout=0.)
    return ACTPolicy(cfg, dataset_stats=stats), image_key


def train(args):
    image_key = 'observation.image' if args.task == 'empuje_t' else 'observation.images.top'
    info, episodes = load_episodes(args.data, image_key)
    a, b = map(int, info['splits']['train'].split(':')); train_eps = episodes[a:b][:args.train_episodes]
    if len(train_eps) != args.train_episodes: raise ValueError('No hay tantos episodios de entrenamiento')
    state = np.concatenate([e['observation.state'] for e in train_eps]).astype('float32')
    action = np.concatenate([e['action'] for e in train_eps]).astype('float32')
    def stats_for(x):
        std=x.std(0); return {'mean':torch.tensor(x.mean(0)), 'std':torch.tensor(np.where(std<1e-6,1,std))}
    stats={'observation.state':stats_for(state), 'action':stats_for(action)}
    torch.manual_seed(args.seed); rng=np.random.default_rng(args.seed); device=torch.device(args.device)
    model, key=build(args.task,args.chunk,False,stats); model.to(device).train()
    opt=torch.optim.AdamW(model.parameters(),lr=args.lr,weight_decay=1e-4)
    contract={'dataset':dataset_fingerprints([args.data]),'task':args.task,'chunk':args.chunk,
              'train_episodes':args.train_episodes,'steps':args.steps,'batch':args.batch,'lr':args.lr,
              'seed':args.seed,'device_type':device.type,'torch':torch.__version__,'lerobot':'0.3.3'}
    resume_path=str(args.out)+'.resume.pt'; pause_path=Path(str(args.out)+'.pause')
    completed=restore_resume(resume_path,contract=contract,model=model,optimizer=opt,rng=rng,device=device) if args.resume else 0
    stopping=False
    def request_stop(signum, frame):
        nonlocal stopping
        stopping=True
    signal.signal(signal.SIGINT,request_stop)
    for step in range(completed,args.steps):
        images, states, actions, masks=[],[],[],[]
        for _ in range(args.batch):
            ep=train_eps[int(rng.integers(len(train_eps)))]; t=int(rng.integers(len(ep['action'])))
            count=min(args.chunk,len(ep['action'])-t)
            images.append(image_at(ep,key,t).transpose(2,0,1).astype('float32')/255)
            states.append(ep['observation.state'][t].astype('float32'))
            future=np.zeros((args.chunk,action.shape[1]),dtype='float32'); future[:count]=ep['action'][t:t+count]
            actions.append(future); masks.append(np.arange(args.chunk)>=count)
        tensors=[torch.as_tensor(np.asarray(x),device=device) for x in (images,states,actions,masks)]
        loss,metrics=model({key:tensors[0],'observation.state':tensors[1],'action':tensors[2],'action_is_pad':tensors[3]})
        opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(),1.); opt.step()
        if step == 0 or (step+1)%100==0: print(step+1,metrics,flush=True)
        pause_requested=stopping or pause_path.exists()
        if (step+1)%args.save_every==0 or pause_requested:
            save_resume(resume_path,completed=step+1,contract=contract,model=model,optimizer=opt,rng=rng,device=device)
            print('Punto reanudable',step+1,resume_path,flush=True)
        if pause_requested:
            pause_path.unlink(missing_ok=True); return
    checkpoint_temp=Path(str(args.out)+'.tmp')
    torch.save({'state_dict':model.state_dict(),'stats':stats,'task':args.task,'chunk':args.chunk,
                'seed':args.seed,'steps':args.steps,'train_episodes':len(train_eps),'contract':contract},checkpoint_temp)
    checkpoint_temp.replace(args.out)
    with open(args.out,'rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
    manifest=Path(str(args.out)+'.manifest.json'); manifest_temp=Path(str(manifest)+'.tmp')
    manifest_temp.write_text(json.dumps({'contract':contract,'sha256':digest},indent=2),encoding='utf-8')
    manifest_temp.replace(manifest)


def evaluate(args):
    from p13_pusht import TareaEmpujeT
    ck=torch.load(args.out,map_location='cpu',weights_only=False)
    if ck['task'] != args.task: raise ValueError('Tarea incorrecta')
    model,key=build(args.task,ck['chunk'],args.ensemble,ck['stats']); model.load_state_dict(ck['state_dict'])
    device=torch.device(args.device); model.to(device).eval()
    if args.task == 'empuje_t': task=TareaEmpujeT()
    else:
        from p13_aloha import TareaAloha
        task=TareaAloha(args.task)
    result_path=Path(args.out+('.ensemble.json' if args.ensemble else '.open.json'))
    partial_path=Path(str(result_path)+'.partial'); pause_path=Path(str(args.out)+'.pause')
    with open(args.out,'rb') as f: checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
    contract={'checkpoint_sha256':checkpoint_hash,'task':args.task,'ensemble':args.ensemble,
              'eval_seed':args.eval_seed,'episodes':args.episodes,'lerobot':'0.3.3',
              'device_type':device.type,'torch':torch.__version__,'max_steps':args.max_steps}
    records=[]; times=[]
    if partial_path.exists():
        partial=json.loads(partial_path.read_text(encoding='utf-8'))
        if partial['contract'] != contract: raise ValueError('Contrato de evaluación parcial distinto')
        records,times=partial['records'],partial['times']
        if [r['seed'] for r in records] != list(range(args.eval_seed,args.eval_seed+len(records))):
            raise ValueError('Semillas de evaluación parcial incompatibles')
    for seed in range(args.eval_seed+len(records),args.eval_seed+args.episodes):
        task.reiniciar(seed); model.reset(); success=False; trace=[]
        for t in range(min(task.pasos_max,args.max_steps) if args.max_steps is not None else task.pasos_max):
            obs=task.observar(True)
            batch={key:torch.as_tensor(obs[key].transpose(2,0,1).copy(),device=device,dtype=torch.float32)[None]/255,
                   'observation.state':torch.as_tensor(obs['observation.state'],device=device,dtype=torch.float32)[None]}
            if device.type=='cuda': torch.cuda.synchronize()
            start=time.perf_counter(); action=model.select_action(batch)[0]
            if device.type=='cuda': torch.cuda.synchronize()
            times.append(time.perf_counter()-start)
            action=action.cpu().numpy()
            if not np.isfinite(action).all(): raise ValueError('Acción no finita')
            applied,reward,ok,done=task.actuar(action); success |= bool(ok)
            trace.append({'action':np.asarray(applied).tolist(),'state':np.asarray(task.estado()).tolist(),'reward':float(reward)})
            if done: break
        records.append({'seed':seed,'success':success,'steps':t+1,'reward':float(reward),'trace':trace})
        print({k:v for k,v in records[-1].items() if k!='trace'},flush=True)
        temp=Path(str(partial_path)+'.tmp')
        temp.write_text(json.dumps({'contract':contract,'records':records,'times':times}),encoding='utf-8')
        temp.replace(partial_path)
        if pause_path.exists():
            pause_path.unlink(); print('Pausa tras episodio',seed,flush=True); return
    k=sum(x['success'] for x in records); lo,hi=wilson(k,len(records))
    result={'contract':contract,'task':args.task,'ensemble':args.ensemble,'successes':k,'episodes':len(records),
            'wilson95':[max(0.,lo),min(1.,hi)],'select_action_latency_ms_median':float(np.median(times)*1000), 'records':records}
    final_temp=Path(str(result_path)+'.tmp')
    final_temp.write_text(json.dumps(result,indent=2),encoding='utf-8')
    final_temp.replace(result_path)
    partial_path.unlink(missing_ok=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('mode',choices=['train','eval'])
    p.add_argument('--task',choices=['empuje_t','transferencia','insercion'],required=True)
    p.add_argument('--data'); p.add_argument('--out',required=True)
    p.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--chunk',type=int,default=100); p.add_argument('--steps',type=int,default=12500)
    p.add_argument('--train-episodes',type=int,default=50); p.add_argument('--batch',type=int,default=8)
    p.add_argument('--lr',type=float,default=1e-4); p.add_argument('--seed',type=int,default=0)
    p.add_argument('--resume',action='store_true'); p.add_argument('--save-every',type=int,default=1000)
    p.add_argument('--episodes',type=int,default=100); p.add_argument('--eval-seed',type=int,default=20000)
    p.add_argument('--max-steps',type=int,help='Solo para diagnósticos; por defecto se usa el horizonte completo')
    p.add_argument('--ensemble',action='store_true'); args=p.parse_args()
    if args.save_every < 1 or args.steps < 1 or args.episodes < 1 or args.train_episodes < 1 or (args.max_steps is not None and args.max_steps<1):
        p.error('Los conteos deben ser positivos')
    if args.mode == 'train' and not args.data: p.error('train necesita --data')
    train(args) if args.mode=='train' else evaluate(args)
