"""Diffusion Policy con MiniLM congelado para las dos metas de lenguaje."""
import argparse
import hashlib
import json
import signal
import time
from pathlib import Path
import numpy as np
import torch
from diffusion_model import EMA, cosine_alphas, noise_loss, ddim
from text_diffusion_model import TextDiffusionPolicy, text_embeddings
from window_data import load_episodes, image_at
from language_tasks import LanguageTask, INSTRUCTIONS
from p13_pusht import wilson
from training_resume import dataset_fingerprints, save_resume, restore_resume


def evaluation_seeds(path,episodes,start):
    seeds=json.loads(Path(path).read_text(encoding='utf-8')) if path else list(range(start,start+episodes))
    if (not isinstance(seeds,list) or len(seeds)!=episodes or
        any(type(seed) is not int or seed<0 for seed in seeds) or len(set(seeds))!=len(seeds)):
        raise ValueError('La lista de semillas debe tener una entrada entera y distinta por episodio')
    return seeds


def train(args):
    groups = []
    for path in (args.blue, args.orange):
        info, eps = load_episodes(path, 'observation.image')
        a, b = map(int, info['splits']['train'].split(':'))
        groups.append(eps[a:b])
    all_train = groups[0] + groups[1]
    states = np.concatenate([e['observation.state'] for e in all_train]).astype('float32')
    acts = np.concatenate([e['action'] for e in all_train]).astype('float32')
    mean, std = states.mean(0), states.std(0); std = np.where(std < 1e-6, 1, std)
    low, high = acts.min(0), acts.max(0); span = np.where(high-low < 1e-6, 1, high-low)
    training_instructions=[INSTRUCTIONS['azul'], INSTRUCTIONS['naranja']]
    embeddings = text_embeddings(training_instructions, args.text_model, args.revision)
    embedding_hash = hashlib.sha256(embeddings.numpy().tobytes()).hexdigest()
    reference_embeddings = embeddings.clone()
    rng = np.random.default_rng(args.seed); torch.manual_seed(args.seed)
    device = torch.device(args.device); embeddings = embeddings.to(device)
    model = TextDiffusionPolicy().to(device); ema = EMA(model, .995)
    alphas = cosine_alphas(100).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=1e-4, weight_decay=1e-6)
    contract={'datasets':dataset_fingerprints([args.blue,args.orange]), 'text_model':args.text_model,
              'revision':args.revision, 'embedding_sha256':embedding_hash,'seed':args.seed,
              'steps':args.steps,'batch':args.batch,'torch':torch.__version__,'device_type':device.type}
    resume_path=str(args.out)+'.resume.pt'; pause_path=Path(str(args.out)+'.pause')
    completed=restore_resume(resume_path,contract=contract,model=model,optimizer=opt,rng=rng,device=device,ema=ema) if args.resume else 0
    stopping=False
    def request_stop(signum, frame):
        nonlocal stopping
        stopping=True
    signal.signal(signal.SIGINT,request_stop)
    for step in range(completed,args.steps):
        images, states_batch, actions, texts = [], [], [], []
        for _ in range(args.batch):
            group = int(rng.integers(2)); ep = groups[group][int(rng.integers(len(groups[group])))]
            t = int(rng.integers(len(ep['action']))); ids = np.minimum(np.arange(t,t+16),len(ep['action'])-1)
            images.append(image_at(ep, 'observation.image', t).transpose(2,0,1).astype('float32') / 255)
            states_batch.append(((ep['observation.state'][t]-mean)/std).astype('float32'))
            actions.append((2*(ep['action'][ids]-low)/span-1).astype('float32')); texts.append(group)
        im, st, ac = [torch.as_tensor(np.asarray(x), device=device) for x in (images,states_batch,actions)]
        text = embeddings[torch.as_tensor(texts, device=device)]
        loss = noise_loss(lambda x,t,i,s: model(x,t,i,s,text), ac, im, st, alphas)
        opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
        opt.step(); ema.update(model)
        if step == 0 or (step+1) % 100 == 0: print(step+1, 'MSE ruido', loss.item(), flush=True)
        pause_requested=stopping or pause_path.exists()
        if (step+1)%args.save_every==0 or pause_requested:
            save_resume(resume_path,completed=step+1,contract=contract,model=model,optimizer=opt,rng=rng,device=device,ema=ema)
            print('Punto reanudable',step+1,resume_path,flush=True)
        if pause_requested:
            pause_path.unlink(missing_ok=True); return
    checkpoint_temp=Path(str(args.out)+'.tmp')
    torch.save({'weights':ema.model.state_dict(), 'mean':mean, 'std':std, 'low':low, 'span':span,
                'steps':args.steps, 'seed':args.seed, 'text_model':args.text_model, 'revision':args.revision,
                'embedding_sha256':embedding_hash,'reference_embeddings':reference_embeddings,
                'training_instructions':training_instructions,
                'train_episodes':[len(x) for x in groups],'contract':contract}, checkpoint_temp)
    checkpoint_temp.replace(args.out)
    with open(args.out,'rb') as f: checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
    manifest=Path(str(args.out)+'.manifest.json'); manifest_temp=Path(str(manifest)+'.tmp')
    manifest_temp.write_text(json.dumps({'contract':contract,'sha256':checkpoint_hash},indent=2),encoding='utf-8')
    manifest_temp.replace(manifest)


def evaluate(args):
    device = torch.device(args.device); ck = torch.load(args.out, map_location='cpu', weights_only=False)
    references=ck.get('training_instructions',['Empuja la T hasta la meta azul','Empuja la T hasta la meta naranja'])
    if args.shape=='l':
        from new_object import install_l_object
        install_l_object()
    seeds=evaluation_seeds(args.seeds_json,args.episodes,args.eval_seed)
    text = text_embeddings([*references,args.instruction], args.text_model, args.revision)
    if not torch.allclose(text[:2], ck['reference_embeddings'], atol=1e-5, rtol=1e-5):
        raise ValueError('El codificador de texto difiere del usado al entrenar')
    embed = text[2:3].to(device)
    model = TextDiffusionPolicy().to(device); model.load_state_dict(ck['weights']); model.eval()
    alphas = cosine_alphas(100).to(device); task = LanguageTask(args.goal)
    with open(args.out,'rb') as f: checkpoint_hash=hashlib.file_digest(f,'sha256').hexdigest()
    contract={'checkpoint_sha256':checkpoint_hash,'instruction':args.instruction,'goal':args.goal,
              'second_goal':args.second_goal,'instruction_protocol':'fixed_for_episode',
              'chunk_transition':'finish_pending_before_replanning','eval_seed':args.eval_seed,'episodes':args.episodes,
              'embedding_reference_sha256':ck['embedding_sha256'],'device_type':device.type,'torch':torch.__version__,
              'max_steps':args.max_steps,'trace_version':2,'shape':args.shape,'evaluation_seeds':seeds}
    partial_path=Path(args.result+'.partial'); pause_path=Path(str(args.out)+'.pause')
    records, times = [], []
    if partial_path.exists():
        partial=json.loads(partial_path.read_text(encoding='utf-8'))
        if partial['contract']!=contract: raise ValueError('Contrato de evaluación parcial distinto')
        records,times=partial['records'],partial['times']
        if [r['seed'] for r in records]!=seeds[:len(records)]:
            raise ValueError('Semillas de evaluación parcial incompatibles')
    for seed in seeds[len(records):]:
        task.goal = args.goal; task.reiniciar(seed); pending = []; phase = 0; trace = []
        generator = torch.Generator(device=device).manual_seed(seed)
        for t in range(min(task.pasos_max,args.max_steps) if args.max_steps is not None else task.pasos_max):
            if not pending:
                obs = task.observar(True)
                im = torch.as_tensor(obs[task.clave_imagen].transpose(2,0,1).copy(),device=device,dtype=torch.float32)[None]/255
                st = torch.as_tensor((obs['observation.state']-ck['mean'])/ck['std'],device=device,dtype=torch.float32)[None]
                if device.type == 'cuda': torch.cuda.synchronize()
                before = time.perf_counter()
                sample = ddim(lambda x,k,i,s: model(x,k,i,s,embed), im, st, alphas, 16, 2, 10, generator)[0]
                if device.type == 'cuda': torch.cuda.synchronize()
                times.append(time.perf_counter()-before); pending = list(sample[:8].cpu().numpy())
            action = (np.clip(pending.pop(0),-1,1)+1)*ck['span']/2 + ck['low']
            if not np.isfinite(action).all(): raise ValueError('Acción no finita')
            applied, _, ok, _ = task.actuar(action)
            pose = task.env.pose()
            trace.append({'action':np.asarray(applied).tolist(),'agent':(task.env.agente()*1000).tolist(), 'object':(pose[:2]*1000).tolist(),
                          'angle':float(pose[2]), 'coverage':task.coverage(), 'phase':phase})
            if ok:
                if phase == 0 and args.second_goal:
                    # La frase compuesta permanece fija; se termina el fragmento
                    # pendiente antes de volver a consultar la política.
                    phase = 1; task.goal = args.second_goal
                else:
                    phase = 2; break
        records.append({'seed':seed, 'success':phase == 2, 'steps':t+1, 'trace':trace})
        print({k:v for k,v in records[-1].items() if k != 'trace'}, flush=True)
        temp=Path(str(partial_path)+'.tmp')
        temp.write_text(json.dumps({'contract':contract,'times':times,'records':records}),encoding='utf-8')
        temp.replace(partial_path)
        if pause_path.exists():
            pause_path.unlink(); print('Pausa tras episodio',seed,flush=True); return
    k = sum(r['success'] for r in records); lo, hi = wilson(k,len(records))
    result = {'contract':contract,'instruction':args.instruction, 'goal':args.goal, 'second_goal':args.second_goal,
              'successes':k, 'episodes':len(records), 'wilson95':[max(0.,lo),min(1.,hi)],
              'model_latency_ms_median':float(np.median(times)*1000), 'records':records}
    result_temp=Path(str(args.result)+'.tmp')
    result_temp.write_text(json.dumps(result, ensure_ascii=False, indent=2),encoding='utf-8')
    result_temp.replace(args.result)
    partial_path.unlink(missing_ok=True)


if __name__ == '__main__':
    p=argparse.ArgumentParser(); p.add_argument('mode',choices=['train','eval'])
    p.add_argument('--blue'); p.add_argument('--orange'); p.add_argument('--out',required=True)
    p.add_argument('--text-model',default='sentence-transformers/all-MiniLM-L6-v2')
    p.add_argument('--revision',default='1110a243fdf4706b3f48f1d95db1a4f5529b4d41')
    p.add_argument('--device',default='cuda' if torch.cuda.is_available() else 'cpu')
    p.add_argument('--steps',type=int,default=10000); p.add_argument('--batch',type=int,default=64)
    p.add_argument('--resume',action='store_true'); p.add_argument('--save-every',type=int,default=1000)
    p.add_argument('--seed',type=int,default=0); p.add_argument('--episodes',type=int,default=100)
    p.add_argument('--eval-seed',type=int,default=70000); p.add_argument('--goal',choices=['azul','naranja'])
    p.add_argument('--seeds-json',help='Lista explícita de semillas para emparejar escenas')
    p.add_argument('--shape',choices=['t','l'],default='t',help='L requiere new_object.py en la ruta de Python')
    p.add_argument('--max-steps',type=int,help='Solo para diagnósticos; por defecto se usa el horizonte completo')
    p.add_argument('--second-goal',choices=['azul','naranja']); p.add_argument('--instruction'); p.add_argument('--result')
    args=p.parse_args()
    if args.save_every<1 or args.steps<1 or args.episodes<1 or (args.max_steps is not None and args.max_steps<1): p.error('Los conteos deben ser positivos')
    if args.mode == 'train': train(args)
    else:
        if not args.goal or not args.instruction or not args.result: p.error('eval requiere goal, instruction y result')
        if args.second_goal == args.goal: p.error('Las dos metas deben ser distintas')
        evaluate(args)
