"""GRPO con Countdown exacto, Qwen2.5-0.5B y grupo de ocho."""
import argparse
import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import sys
import time
import uuid
import torch
import pyarrow as pa
from datasets import Dataset
from transformers import AutoModelForCausalLM,AutoTokenizer
from transformers import TrainerCallback
from peft import LoraConfig,TaskType
from trl import GRPOConfig,GRPOTrainer
import trl.trainer.utils as trl_utils
import trl.kernels.chunked_logprob as trl_chunked
import countdown
import reward_countdown
from countdown import make_tasks,question

REV='7ae557604adf67be50417f59c2c2f167def9a775'

class AtomicGRPOTrainer(GRPOTrainer):
    """Publica el checkpoint solo después de guardar todos sus componentes."""
    def _measure(self,name,fn,*args,**kwargs):
        if not getattr(self,'profile_file',None):return fn(*args,**kwargs)
        torch.cuda.synchronize();start=time.perf_counter()
        try:return fn(*args,**kwargs)
        finally:
            torch.cuda.synchronize()
            free,total=torch.cuda.mem_get_info()
            with self.profile_file.open('a',encoding='utf8') as f:
                f.write(json.dumps({'step':self.state.global_step,'stage':name,'seconds':time.perf_counter()-start,
                                    'cuda_allocated':torch.cuda.memory_allocated(),'cuda_peak':torch.cuda.max_memory_allocated(),
                                    'cuda_reserved':torch.cuda.memory_reserved(),'cuda_free_global':free,'cuda_total':total,
                                    'cpu_threads':torch.get_num_threads()})+'\n')
    def _generate(self,*args,**kwargs):
        return self._measure('generation',super()._generate,*args,**kwargs)
    def _generate_single_turn(self,*args,**kwargs):
        if not getattr(self,'profile_file',None) or not self.use_vllm:
            return super()._generate_single_turn(*args,**kwargs)
        backend=self.vllm_generation
        sync,generate=backend.sync_weights,backend.generate
        backend.sync_weights=lambda *a,**kw:self._measure('vllm_sync_weights',sync,*a,**kw)
        backend.generate=lambda *a,**kw:self._measure('vllm_generate',generate,*a,**kw)
        try:return super()._generate_single_turn(*args,**kwargs)
        finally:backend.sync_weights,backend.generate=sync,generate
    def _get_per_token_logps_and_entropies(self,*args,**kwargs):
        name='token_logps_grad' if torch.is_grad_enabled() else 'token_logps_no_grad'
        return self._measure(name,super()._get_per_token_logps_and_entropies,*args,**kwargs)
    def training_step(self,*args,**kwargs):
        if not getattr(self,'profile_file',None):
            return super().training_step(*args,**kwargs)
        backward=self.accelerator.backward
        def timed_backward(*a,**kw):
            return self._measure('backward',backward,*a,**kw)
        self.accelerator.backward=timed_backward
        try:
            return self._measure('training_step_including_prepare_and_backward',super().training_step,*args,**kwargs)
        finally:
            self.accelerator.backward=backward
    def _save_checkpoint(self,model,trial):
        parent=Path(self.args.output_dir)
        staging=parent/('.staging-'+uuid.uuid4().hex)
        staging.mkdir(parents=True)
        original=self.args.output_dir
        try:
            self.args.output_dir=str(staging)
            super()._save_checkpoint(model,trial)
            source=staging/f'checkpoint-{self.state.global_step}'
            expected=['adapter_model.safetensors','optimizer.pt','scheduler.pt','rng_state.pth','trainer_state.json']
            missing=[x for x in expected if not (source/x).is_file()]
            if missing:raise RuntimeError(f'Checkpoint incompleto: {missing}')
            marker={'step':self.state.global_step,'sha256':{x:digest(source/x) for x in expected}}
            (source/'complete.json').write_text(json.dumps(marker,indent=2),encoding='utf8')
            target=parent/source.name
            if target.exists():raise FileExistsError(f'Checkpoint ya existe: {target}')
            os.replace(source,target)
        finally:
            self.args.output_dir=original
        try:staging.rmdir()
        except OSError:
            # TRL puede dejar un README en la raíz temporal al guardar el
            # adaptador. Se conserva para auditoría; el checkpoint publicado
            # ya es completo y el residuo no debe abortar la pausa.
            print('Directorio auxiliar conservado:',staging,flush=True)

class SafeStop(TrainerCallback):
    def __init__(self,stop_file):self.stop_file=Path(stop_file);self.paused=False
    def on_step_end(self,args,state,control,**kwargs):
        if state.global_step<=10:control.should_save=True
        if self.stop_file.exists():
            control.should_save=True;control.should_training_stop=True;self.paused=True
        return control

def last_valid_checkpoint(folder):
    found=[]
    for path in Path(folder).glob('checkpoint-*'):
        try:
            meta=json.loads((path/'complete.json').read_text(encoding='utf8'))
            if int(path.name.split('-')[-1])!=meta['step']:raise ValueError('Paso incorrecto')
            required={'adapter_model.safetensors','optimizer.pt','scheduler.pt','rng_state.pth','trainer_state.json'}
            if set(meta['sha256'])!=required:raise ValueError('Lista de componentes incompleta')
            if any(digest(path/name)!=sha for name,sha in meta['sha256'].items()):raise ValueError('Hash incorrecto')
            if json.loads((path/'trainer_state.json').read_text(encoding='utf8'))['global_step']!=meta['step']:
                raise ValueError('Estado del entrenador no coincide con el paso')
            found.append((meta['step'],path))
        except (OSError,ValueError,KeyError,json.JSONDecodeError) as error:
            raise ValueError(f'Checkpoint inválido {path}: {error}') from error
    return max(found,key=lambda x:x[0]) if found else (0,None)

def reconcile_trace(path,step):
    if not path.exists():
        if step:raise ValueError('Checkpoint sin traza de generaciones')
        return
    raw=path.read_bytes();lines=raw.splitlines(keepends=True)
    kept=[];discarded=[];groups={}
    for i,line in enumerate(lines):
        try:row=json.loads(line.decode('utf8'))
        except (UnicodeDecodeError,json.JSONDecodeError) as error:
            if i!=len(lines)-1 or line.endswith(b'\n'):raise ValueError(f'Traza corrupta en línea {i+1}') from error
            discarded.append(line);continue
        if row['step']<step:
            groups.setdefault((row['step'],row['task']),0)
            groups[(row['step'],row['task'])]+=1;kept.append(line)
        else:discarded.append(line)
    if len(groups)!=step or any(n!=8 for n in groups.values()) or {s for s,_ in groups}!=set(range(step)):
        raise ValueError('Grupos anteriores al checkpoint incompletos o repetidos')
    if discarded:
        archive=path.with_name(f'rollouts-uncommitted-{uuid.uuid4().hex}.jsonl')
        archive.write_bytes(b''.join(discarded))
        tmp=path.with_suffix('.tmp');tmp.write_bytes(b''.join(kept));os.replace(tmp,path)

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--steps',type=int,default=900);ap.add_argument('--train-count',type=int,default=300)
    ap.add_argument('--microbatch',type=int,choices=(1,2,4,8),default=1)
    ap.add_argument('--cpu-threads',type=int,default=1)
    ap.add_argument('--profile',action='store_true')
    ap.add_argument('--vllm-server',default=None,help='Servidor TRL vLLM en WSL; requiere sincronización NCCL')
    ap.add_argument('--vllm-colocate',action='store_true',help='vLLM y entrenador en el mismo proceso WSL')
    ap.add_argument('--continuous-batching',action='store_true',help='Generación experimental con generate_batch de Transformers')
    args=ap.parse_args();base=Path(args.model_path)
    if base.name!=REV or not 1<=args.train_count<=300 or args.steps<1 or args.cpu_threads<1:ap.error('Revisión, datos, pasos o hilos inválidos')
    if (args.vllm_server or args.vllm_colocate) and sys.platform=='win32':ap.error('TRL con vLLM requiere ejecutar el entrenador en WSL')
    if sum((bool(args.vllm_server),args.vllm_colocate,args.continuous_batching))>1:ap.error('Selecciona un único backend de generación')
    if not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    torch.set_num_threads(args.cpu_threads)
    # Windows dispone de Triton importable pero carece de compilador C en este
    # entorno. Usar el camino PyTorch de TRL solo en este proceso, sin tocar
    # el paquete compartido ni alterar el objetivo de GRPO.
    kernel_backend='pytorch_fallback' if sys.platform=='win32' else 'trl_default'
    if sys.platform=='win32':
        trl_utils.is_triton_available=lambda:False
        trl_chunked._TRITON_AVAILABLE=False
    train,_=make_tasks(300,200);train=train[:args.train_count]
    rows=[{'prompt':[{'role':'user','content':question(t)}],
           'numbers':t['numbers'],'target':t['target'],'task_index':i} for i,t in enumerate(train)]
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    protocol={'revision':REV,'model_sha256':digest(base/'model.safetensors'),
              'countdown_sha256':digest(countdown.__file__),'reward_sha256':digest(reward_countdown.__file__),
              'code_sha256':digest(__file__),'trl':importlib.metadata.version('trl'),
              'transformers':importlib.metadata.version('transformers'),'peft':importlib.metadata.version('peft'),
              'torch':torch.__version__,'train_count':args.train_count,'steps':args.steps,'group':8,
              'max_completion_length':256,'temperature':1.,'top_p':1.,'top_k':0,'repetition_penalty':1.,
              'reward':'corrección exacta de respuesta delimitada + 0.1 * progreso de formato',
              'format_progress':'0, .25, .5, .75 o 1 por etiquetas ordenadas; 1 requiere formato estricto',
              'loss_type':'grpo','scale_rewards':'group',
              'beta':.01,'epsilon':.2,'learning_rate':1e-5,'num_iterations':1,
              'gradient_checkpointing':True,'bf16':True,'scheduler':'linear',
              'lora':{'rank':8,'alpha':16,'dropout':0.,'targets':['q_proj','k_proj','v_proj','o_proj']},
              'seed':4210,'gpu':torch.cuda.get_device_name(),'kernel_backend':kernel_backend,
              'microbatch':args.microbatch,'accumulation':8//args.microbatch,'cpu_threads':args.cpu_threads,
              'profile':args.profile,
              'generation_backend':'trl-vllm-server' if args.vllm_server else ('trl-vllm-colocate' if args.vllm_colocate else ('transformers-continuous' if args.continuous_batching else 'transformers')),
              'vllm_server':args.vllm_server,
              'vllm_version':importlib.metadata.version('vllm') if args.vllm_server or args.vllm_colocate else None,
              'vllm_importance_sampling':{'enabled':True,'mode':'sequence_mask','maximum_ratio':3.0} if args.vllm_server or args.vllm_colocate else None,
              'vllm_colocate':{'gpu_memory_utilization':.3,'kv_cache_memory_bytes':134217728,
                               'kv_note':'vLLM ignora gpu_memory_utilization para dimensionar KV cuando se fija memoria explícita',
                               'max_model_length':512,'tensor_parallel_size':1,'sleep_mode':False} if args.vllm_colocate else None,
              'vllm_environment':{key:os.environ.get(key) for key in ('VLLM_WORKER_MULTIPROC_METHOD','VLLM_USE_V2_MODEL_RUNNER','VLLM_USE_FLASHINFER_SAMPLER')} if args.vllm_server or args.vllm_colocate else None,
              'continuous_batching':{'page_size':256,'num_blocks':24,'max_batch_tokens':4096,'max_requests_per_batch':8,
                                     'use_async_batching':False,'use_cuda_graph':False} if args.continuous_batching else None,
              'checkpoints':'cada paso hasta 10, después cada 100, y pausa solicitada por archivo PAUSE'}
    manifest=out/'protocol.json'
    if manifest.exists() and json.loads(manifest.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo diferente')
    if not manifest.exists():manifest.write_text(json.dumps(protocol,ensure_ascii=False,indent=2),encoding='utf8')
    torch.manual_seed(4210)
    load_started=time.perf_counter()
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True);tok.pad_token=tok.eos_token;tok.padding_side='left'
    model=AutoModelForCausalLM.from_pretrained(base,dtype=torch.bfloat16,local_files_only=True)
    load_seconds=time.perf_counter()-load_started
    model.generation_config.temperature=1.;model.generation_config.top_p=1.;model.generation_config.top_k=0
    model.generation_config.repetition_penalty=1.
    eos=model.generation_config.eos_token_id
    eos_ids=set(eos if isinstance(eos,list) else [eos]) | {tok.eos_token_id}
    trace=out/'rollouts.jsonl'
    def unpack(completion):
        return completion[-1]['content'] if isinstance(completion,list) else completion
    def format_reward(completions,completion_ids,numbers,target,task_index,trainer_state,**kwargs):
        values=[]
        with trace.open('a',encoding='utf8') as f:
            for completion,ids,nums,goal,idx in zip(completions,completion_ids,numbers,target,task_index):
                text=unpack(completion); grade=reward_countdown.grade(text,nums,goal)
                values.append(float(grade['format']))
                f.write(json.dumps({'step':trainer_state.global_step,'task':idx,'numbers':nums,'target':goal,
                                    'text':text,'tokens_out':len(ids),
                                    'truncated':len(ids)>=256 and (not ids or ids[-1] not in eos_ids),**grade},ensure_ascii=False)+'\n')
        return values
    def correct_reward(completions,numbers,target,**kwargs):
        return [float(reward_countdown.grade(unpack(text),nums,goal)['correct']) for text,nums,goal in zip(completions,numbers,target)]
    backend_options=({'use_vllm':True,'vllm_mode':'server','vllm_server_base_url':args.vllm_server,
                      'vllm_importance_sampling_correction':True,'vllm_importance_sampling_mode':'sequence_mask',
                      'vllm_importance_sampling_clip_max':3.0} if args.vllm_server else {})
    if args.vllm_colocate:
        backend_options={'use_vllm':True,'vllm_mode':'colocate','vllm_gpu_memory_utilization':.3,
                         'vllm_max_model_length':512,'vllm_tensor_parallel_size':1,'vllm_enable_sleep_mode':False,
                         'vllm_importance_sampling_correction':True,'vllm_importance_sampling_mode':'sequence_mask',
                         'vllm_importance_sampling_clip_max':3.0}
    if args.continuous_batching:
        backend_options={'use_transformers_continuous_batching':True,
                         'transformers_continuous_batching_config':protocol['continuous_batching']}
    if args.vllm_colocate:
        # TRL 1.19 no expone el tamaño explícito de KV; se limita únicamente
        # esa reserva, no el número de muestras ni su longitud.
        import trl.generation.vllm_generation as vllm_generation
        llm_constructor=vllm_generation.LLM
        def llm_with_fixed_kv(*a,**kw):
            kw['kv_cache_memory_bytes']=134217728
            return llm_constructor(*a,**kw)
        vllm_generation.LLM=llm_with_fixed_kv
    config=GRPOConfig(output_dir=str(out/'trainer'),per_device_train_batch_size=args.microbatch,
        gradient_accumulation_steps=8//args.microbatch,num_generations=8,max_completion_length=256,
        max_steps=args.steps,learning_rate=1e-5,beta=.01,epsilon=.2,num_iterations=1,
        temperature=1.,top_p=1.,top_k=0,repetition_penalty=1.,scale_rewards='group',loss_type='grpo',
        reward_weights=[.1,1.],logging_steps=1,save_steps=100,report_to='none',seed=4210,
        bf16=True,gradient_checkpointing=True,remove_unused_columns=False,**backend_options)
    lora=LoraConfig(task_type=TaskType.CAUSAL_LM,r=8,lora_alpha=16,lora_dropout=0.,
                    target_modules=['q_proj','k_proj','v_proj','o_proj'])
    pause=SafeStop(out/'PAUSE')
    if pause.stop_file.exists():raise ValueError('Quita el archivo PAUSE para iniciar o reanudar el entrenamiento')
    init_started=time.perf_counter()
    # Un hash explícito de los datos evita la incompatibilidad de dill/Arrow
    # detectada en WSL al calcular la huella automática de una tabla en memoria.
    fingerprint=hashlib.sha256(json.dumps(rows,sort_keys=True,ensure_ascii=False).encode('utf8')).hexdigest()[:16]
    dataset=Dataset(pa.Table.from_pylist(rows),fingerprint=fingerprint)
    trainer=AtomicGRPOTrainer(model=model,reward_funcs=[format_reward,correct_reward],args=config,
                        train_dataset=dataset,processing_class=tok,peft_config=lora,callbacks=[pause])
    torch.cuda.synchronize()
    free,total=torch.cuda.mem_get_info()
    with (out/'initialization.jsonl').open('a',encoding='utf8') as f:
        f.write(json.dumps({'model_load_seconds':load_seconds,'trainer_init_seconds':time.perf_counter()-init_started,
                            'cuda_allocated':torch.cuda.memory_allocated(),'cuda_peak':torch.cuda.max_memory_allocated(),
                            'cuda_reserved':torch.cuda.memory_reserved(),'cuda_free_global':free,'cuda_total':total})+'\n')
    trainer.profile_file=out/'profile.jsonl' if args.profile else None
    step,checkpoint=last_valid_checkpoint(out/'trainer')
    reconcile_trace(trace,step)
    start=time.perf_counter();trainer.train(resume_from_checkpoint=checkpoint)
    elapsed=time.perf_counter()-start
    with (out/'runs.jsonl').open('a',encoding='utf8') as f:
        f.write(json.dumps({'from_step':step,'to_step':trainer.state.global_step,
                            'seconds_wall':elapsed,'paused':pause.paused},ensure_ascii=False)+'\n')
    if pause.paused and trainer.state.global_step<args.steps:
        step,path=last_valid_checkpoint(out/'trainer')
        if step!=trainer.state.global_step:raise RuntimeError('Pausa sin checkpoint del último paso')
        (out/'paused.json').write_text(json.dumps({'step':step,'checkpoint':str(path),'seconds_this_run':elapsed},indent=2),encoding='utf8')
        print('Pausa guardada en paso',step,flush=True)
        return
    final=out/'final';trainer.save_model(str(final));tok.save_pretrained(final)
    (out/'history.json').write_text(json.dumps(trainer.state.log_history,ensure_ascii=False,indent=2),encoding='utf8')
    result={'steps':trainer.state.global_step,'train_seconds_this_run':elapsed,
            'adapter_sha256':digest(final/'adapter_model.safetensors'),
            'note':'El tiempo depende de la concurrencia. Revisar rollouts y evaluaciones separadas.'}
    (out/'completed.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(result,ensure_ascii=False),flush=True)

if __name__=='__main__':main()
