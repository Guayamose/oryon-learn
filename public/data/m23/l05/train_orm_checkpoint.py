"""Entrenamiento LoRA con checkpoints reanudables por bloques de pasos.

Una ejecución corta es solo una prueba de flujo y usa ruta y manifiesto propios.
"""
import argparse,json,math,os,random,sys,time,uuid
from pathlib import Path
import train_generate_fast as common

MODEL='Qwen/Qwen2.5-0.5B-Instruct'
REV='7ae557604adf67be50417f59c2c2f167def9a775'

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--input',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--model-path',required=True);ap.add_argument('--device',choices=['cpu','cuda'],default='cuda')
    ap.add_argument('--batch',type=int,default=4,help='Microbatch; acumulación de gradientes = 1')
    ap.add_argument('--checkpoint-every',type=int,default=100);ap.add_argument('--max-steps',type=int)
    ap.add_argument('--smoke',action='store_true')
    args=ap.parse_args()
    if Path(args.model_path).name!=REV:ap.error('Snapshot de otra revisión')
    if args.batch<1 or args.checkpoint_every<1 or (args.max_steps is not None and args.max_steps<1):ap.error('Límites inválidos')
    import torch,transformers,peft
    from transformers import AutoTokenizer,AutoModelForSequenceClassification
    from peft import LoraConfig,TaskType,get_peft_model,PeftModel
    if args.device=='cuda' and not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    if args.device=='cpu':torch.set_num_threads(2)
    torch.manual_seed(42);random.seed(42)
    rows=[json.loads(s) for s in Path(args.input).read_text(encoding='utf8').splitlines()]
    keys=[(r['problem'],r['sample']) for r in rows]
    if len(set(keys))!=len(rows):raise ValueError('Registros duplicados')
    if not args.smoke and set(keys)!={(i,j) for i in range(2000) for j in range(16)}:
        raise ValueError('Se requieren 2000 problemas con 16 muestras')
    train=[r for r in rows if r['problem']<1800 and r['label'] is not None]
    valid=[r for r in rows if 1800<=r['problem']<2000 and r['label'] is not None]
    if not train or not valid or set(r['label'] for r in train)!={0,1}:raise ValueError('Faltan ambas clases o validación')
    order=list(range(len(train)));random.Random(42).shuffle(order)
    total=math.ceil(len(order)/args.batch)
    source=Path(args.model_path)
    names=['config.json','generation_config.json','tokenizer_config.json','tokenizer.json','merges.txt','vocab.json','model.safetensors']
    hashes={name:common.digest(source/name) for name in names}
    device_info={'name':torch.cuda.get_device_name(),'capability':list(torch.cuda.get_device_capability()),'cuda':torch.version.cuda} if args.device=='cuda' else {'name':'cpu'}
    protocol={'model':MODEL,'revision':REV,'input_sha256':common.digest(args.input),'model_sha256':hashes,
              'code_sha256':common.digest(__file__),'helper_sha256':common.digest(common.__file__),
              'torch':torch.__version__,'transformers':transformers.__version__,'peft':peft.__version__,
              'device':device_info,'dtype':'bfloat16','seed':42,'order':'python_random_42','batch':args.batch,'gradient_accumulation':1,
              'max_length':768,'lora_r':8,'lora_alpha':16,'lora_dropout':.05,'targets':['q_proj','v_proj'],
              'optimizer':'AdamW','learning_rate':2e-4,'epochs':1,'steps':total,'smoke':args.smoke}
    out=Path(args.output);meta=out/'protocol.json'
    if out.exists() and any(out.iterdir()) and not meta.exists():raise ValueError('Salida previa sin manifiesto')
    out.mkdir(exist_ok=True,parents=True)
    if meta.exists():
        if json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo distinto')
    else:common.atomic_write(meta,json.dumps(protocol,ensure_ascii=False,indent=2).encode('utf8'))
    checkpoints=[]
    for p in sorted(out.glob('checkpoint-*')):
        if not p.is_dir() or len(p.name)!=17 or not p.name[11:].isdigit():raise ValueError('Checkpoint inesperado')
        step=int(p.name[11:]);m=json.loads((p/'checkpoint.json').read_text(encoding='utf8'))
        if (step!=m['step'] or m['adapter_sha256']!=common.digest(p/'adapter_model.safetensors')
            or m['adapter_config_sha256']!=common.digest(p/'adapter_config.json') or m['state_sha256']!=common.digest(p/'state.pt')):
            raise ValueError('Checkpoint corrupto')
        checkpoints.append((step,p))
    if checkpoints and (checkpoints[-1][0]>total or len({x[0] for x in checkpoints})!=len(checkpoints)):
        raise ValueError('Pasos de checkpoint inválidos')
    final=out/'final'
    if final.exists():
        manifest=json.loads((final/'completed.json').read_text(encoding='utf8'))
        if (manifest['step']!=total or manifest['adapter_sha256']!=common.digest(final/'adapter_model.safetensors')
            or any(common.digest(final/name)!=sha for name,sha in manifest['files_sha256'].items())):
            raise ValueError('Modelo final corrupto')
        print('Entrenamiento ya completo:',total,'pasos');return
    tok=AutoTokenizer.from_pretrained(source,local_files_only=True);tok.pad_token=tok.eos_token
    base=AutoModelForSequenceClassification.from_pretrained(source,num_labels=1,dtype=torch.bfloat16,local_files_only=True)
    base.config.pad_token_id=tok.pad_token_id;base.config.use_cache=False
    if checkpoints:
        step_start,previous=checkpoints[-1]
        model=PeftModel.from_pretrained(base,previous,is_trainable=True).to(args.device)
    else:
        step_start=0
        config=LoraConfig(task_type=TaskType.SEQ_CLS,r=8,lora_alpha=16,lora_dropout=.05,
                          target_modules=['q_proj','v_proj'],modules_to_save=['score'])
        model=get_peft_model(base,config).to(args.device)
    optimizer=torch.optim.AdamW((p for p in model.parameters() if p.requires_grad),lr=2e-4)
    if checkpoints:
        state=torch.load(previous/'state.pt',map_location='cpu',weights_only=True)
        if state['step']!=step_start:raise ValueError('Estado y checkpoint no coinciden')
        optimizer.load_state_dict(state['optimizer']);torch.set_rng_state(state['rng_cpu'])
        if args.device=='cuda':torch.cuda.set_rng_state_all(state['rng_cuda'])
    def save_checkpoint(step):
        tmp=out/('checkpoint.tmp-'+uuid.uuid4().hex);tmp.mkdir()
        model.save_pretrained(tmp)
        state={'step':step,'optimizer':optimizer.state_dict(),'rng_cpu':torch.get_rng_state(),
               'rng_cuda':torch.cuda.get_rng_state_all() if args.device=='cuda' else []}
        torch.save(state,tmp/'state.pt')
        with (tmp/'state.pt').open('rb+') as f:os.fsync(f.fileno())
        data={'step':step,'adapter_sha256':common.digest(tmp/'adapter_model.safetensors'),
              'adapter_config_sha256':common.digest(tmp/'adapter_config.json'),
              'state_sha256':common.digest(tmp/'state.pt')}
        common.atomic_write(tmp/'checkpoint.json',json.dumps(data).encode('utf8'))
        os.replace(tmp,out/f'checkpoint-{step:06}')
    model.train();criterion=torch.nn.BCEWithLogitsLoss()
    stop=min(total,args.max_steps) if args.max_steps is not None else total
    if args.device=='cuda':torch.cuda.synchronize();torch.cuda.reset_peak_memory_stats()
    started=time.perf_counter()
    print('train',len(train),'valid',len(valid),'sin etiqueta',sum(r['label'] is None for r in rows),
          'pasos',total,'reanudar',step_start,flush=True)
    for step in range(step_start,stop):
        batch=[train[order[j]] for j in range(args.batch*step,min(args.batch*(step+1),len(order)))]
        texts=['Question: '+r['question']+'\nSolution: '+r['text'] for r in batch]
        inputs=tok(texts,padding=True,truncation=True,max_length=768,return_tensors='pt').to(args.device)
        labels=torch.tensor([r['label'] for r in batch],dtype=torch.float32,device=args.device)
        optimizer.zero_grad(set_to_none=True)
        logits=model(**inputs).logits.squeeze(-1).float();loss=criterion(logits,labels)
        if not torch.isfinite(loss):raise ValueError('Pérdida no finita')
        loss.backward()
        gradient_checks=[torch.isfinite(p.grad).all() for p in model.parameters() if p.requires_grad and p.grad is not None]
        if not gradient_checks or not torch.stack(gradient_checks).all():
            raise ValueError('Gradiente no finito')
        optimizer.step()
        if (step+1)%args.checkpoint_every==0 or step+1==stop:
            save_checkpoint(step+1)
            if args.device=='cuda':torch.cuda.synchronize()
            memory={'allocated_bytes':torch.cuda.max_memory_allocated(),'reserved_bytes':torch.cuda.max_memory_reserved()} if args.device=='cuda' else None
            print('paso',step+1,'de',total,'pérdida',float(loss.detach()),'segundos',round(time.perf_counter()-started,3),'memoria',memory,flush=True)
    if stop==total:
        tmp=out/('final.tmp-'+uuid.uuid4().hex);tmp.mkdir();model.save_pretrained(tmp);tok.save_pretrained(tmp)
        hashes={p.name:common.digest(p) for p in tmp.iterdir() if p.is_file()}
        common.atomic_write(tmp/'completed.json',json.dumps({'step':total,'adapter_sha256':common.digest(tmp/'adapter_model.safetensors'),
                                                             'files_sha256':hashes}).encode('utf8'))
        os.replace(tmp,final);print('Modelo final guardado',flush=True)

if __name__=='__main__':main()
