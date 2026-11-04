# La prueba corta separa el proceso para liberar memoria antes del siguiente laboratorio.
import linecache, os, subprocess, sys, tempfile
from pathlib import Path

if os.getenv('ORYON_QUICK') == '1' and os.getenv('ORYON_BENCH_CHILD') != '1':
    source = ''.join(linecache.getlines(sys._getframe().f_code.co_filename))
    if not source:
        raise RuntimeError('No se pudo recuperar el código de la celda para aislar la prueba corta')
    child_env = os.environ.copy()
    child_env['ORYON_BENCH_CHILD'] = '1'
    with tempfile.TemporaryDirectory(prefix='oryon-bench-') as folder:
        worker = Path(folder) / 'laboratorio.py'
        worker.write_text(source, encoding='utf-8')
        child = subprocess.run([sys.executable, str(worker)], env=child_env, capture_output=True, text=True, encoding='utf-8', errors='replace')
    print(child.stdout, end='')
    if child.stderr:
        sys.stderr.write(child.stderr)
    if child.returncode:
        raise RuntimeError(f'El laboratorio aislado terminó con código {child.returncode}')
else:
    """DPO por pares, referencia precalculada y evaluación con el RM de m20-l18."""
    import gc
    import hashlib
    import json
    import math
    import os
    import random
    from collections.abc import Mapping
    from pathlib import Path

    import numpy as np
    import torch
    from datasets import load_dataset
    from huggingface_hub import snapshot_download
    from peft import LoraConfig, PeftModel, get_peft_model
    from safetensors.torch import load_file
    from torch.nn import functional as F
    from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

    QUICK=os.getenv('ORYON_QUICK')=='1'
    OFFLINE=os.getenv('ORYON_OFFLINE')=='1'
    LOCAL=os.getenv('ORYON_REWARD_JSONL','')
    REWARD=Path(os.getenv('ORYON_REWARD_DIR','./oryon-reward'))
    OUT=Path(os.getenv('ORYON_DPO_DIR','./oryon-dpo'))
    MODEL='Qwen/Qwen2.5-0.5B-Instruct'
    REV='7ae557604adf67be50417f59c2c2f167def9a775'
    DATA='HuggingFaceH4/ultrafeedback_binarized'
    DATA_REV='3949bf5f8c17c394422ccfab0c31ea9c20bdeb85'
    SEED=2020; BETA=float(os.getenv('ORYON_DPO_BETA','0.1')); MAX_CONTEXT=384
    if not math.isfinite(BETA) or BETA<=0: raise ValueError('ORYON_DPO_BETA debe ser finito y positivo')
    N_TRAIN,N_VAL,N_TEST=(8,2,2) if QUICK else (512,64,64)
    UPDATES=2 if QUICK else 512
    EVAL_EVERY=1 if QUICK else 64
    NEW_TOKENS=24 if QUICK else 128
    torch.set_num_threads(1)

    def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()
    def normal(text): return ' '.join(text.split()).casefold()
    def file_hash(path):
        h=hashlib.sha256()
        with Path(path).open('rb') as f:
            for b in iter(lambda:f.read(1048576),b''): h.update(b)
        return h.hexdigest()
    def write_json(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2),encoding='utf-8')
    def hash_files(path): return {p.name:file_hash(p) for p in sorted(Path(path).glob('*.safetensors'))}
    def unpack_ids(value): return value['input_ids'] if isinstance(value,Mapping) else value

    def encode_pair(tok,row):
        # No se admite que texto ordinario se interprete como control de plantilla.
        for text in (row['prompt'],row['chosen'],row['rejected']):
            if not isinstance(text,str) or not text.strip(): raise ValueError('Campo vacío')
            if any(s and s in text for s in tok.all_special_tokens): raise ValueError('Grafía de control en contenido')
        messages=[{'role':'user','content':row['prompt']}]
        prefix=unpack_ids(tok.apply_chat_template(messages,tokenize=True,add_generation_prompt=True))
        eos=tok.convert_tokens_to_ids('<|im_end|>')
        if eos in (None,tok.unk_token_id): raise ValueError('Falta delimitador final')
        output=[]
        for answer in (row['chosen'],row['rejected']):
            full=unpack_ids(tok.apply_chat_template(messages+[{'role':'assistant','content':answer}],
                                                   tokenize=True,add_generation_prompt=False))
            if full[:len(prefix)]!=prefix: raise ValueError('La frontera de la plantilla no es composicional')
            try: end=full.index(eos,len(prefix))
            except ValueError as exc: raise ValueError('La respuesta carece de EOS') from exc
            tail=full[end+1:]
            if tail!=tok.encode('\n',add_special_tokens=False): raise ValueError('Sufijo de plantilla inesperado')
            ids=full[:end+1]
            if len(ids)>MAX_CONTEXT or end==len(prefix): raise ValueError('Respuesta vacía o fuera de contexto')
            output.append({'ids':ids,'start':len(prefix),'response_tokens':len(ids)-len(prefix)})
        return output[0],output[1]

    def sequence_logp(model,ids,start):
        if not 1<=start<len(ids): raise ValueError('Frontera de respuesta inválida')
        x=torch.tensor([ids],dtype=torch.long,device='cuda')
        logits=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,start-1:-1].float()
        target=x[0,start:]
        return logits.log_softmax(-1).gather(1,target[:,None]).sum()

    def dpo_loss(policy_chosen,policy_rejected,ref_chosen,ref_rejected,beta):
        return F.softplus(-beta*((policy_chosen-ref_chosen)-(policy_rejected-ref_rejected)))

    def raw_pairs():
        if LOCAL:
            with open(LOCAL,encoding='utf-8') as f:
                for line in f:
                    row=json.loads(line)
                    if row.get('split')=='train_prefs': yield row
        else:
            if OFFLINE: raise ValueError('Modo sin red: fija ORYON_REWARD_JSONL')
            yield from load_dataset(DATA,split='train_prefs',revision=DATA_REV,streaming=True)

    def parse(row):
        a,b=row.get('chosen'),row.get('rejected')
        if not isinstance(a,list) or not isinstance(b,list) or len(a)!=2 or len(b)!=2: raise ValueError('Par inválido')
        if not all(isinstance(m,dict) for m in a+b): raise ValueError('Mensaje inválido')
        if [m.get('role') for m in a]!=['user','assistant'] or [m.get('role') for m in b]!=['user','assistant']:
            raise ValueError('Roles inválidos')
        q,c,r=a[0].get('content'),a[1].get('content'),b[1].get('content')
        if not all(isinstance(t,str) and t.strip() for t in (q,c,r)) or q!=b[0].get('content') or c==r:
            raise ValueError('Texto o prompt inválido')
        sw,sl=row.get('score_chosen'),row.get('score_rejected')
        if not isinstance(sw,(int,float)) or not isinstance(sl,(int,float)) or not math.isfinite(sw) or not math.isfinite(sl) or sw<=sl:
            raise ValueError('Puntuaciones ausentes, empatadas o inconsistentes')
        return {'prompt':q,'chosen':c,'rejected':r,'prompt_hash':sha(normal(q))}

    def collect_pairs(tok,reward_report):
        # Test solo de prompts no vistos en entrenamiento ni validación del RM previo.
        denied=set(reward_report['train_prompt_hashes'])|set(reward_report['validation_prompt_hashes'])
        allowed=set(reward_report['test_prompt_hashes']); test=[]; seen=set()
        for item in reward_report['test']:
            row={k:item[k] for k in ('prompt','chosen','rejected','prompt_hash')}
            key=sha(normal(row['prompt']))
            if key!=row['prompt_hash'] or key not in allowed or key in denied: raise ValueError('Test RM incoherente')
            if key in seen: continue
            try: c,r=encode_pair(tok,row)
            except ValueError: continue
            row.update({'chosen_enc':c,'rejected_enc':r}); test.append(row); seen.add(key)
            if len(test)==N_TEST: break
        if len(test)<N_TEST: raise ValueError('Faltan prompts test separados del RM')
        # Excluir todos los prompts test RM, no solo los seleccionados para DPO.
        blocked=allowed; train=[]; val=[]; seen=set()
        for raw in raw_pairs():
            try: row=parse(raw); c,r=encode_pair(tok,row)
            except (ValueError,AttributeError,KeyError): continue
            key=row['prompt_hash']
            if key in blocked or key in seen: continue
            seen.add(key); row.update({'chosen_enc':c,'rejected_enc':r})
            bucket=val if int(key[:8],16)%10==0 else train
            cap=N_VAL if bucket is val else N_TRAIN
            if len(bucket)<cap: bucket.append(row)
            if len(train)==N_TRAIN and len(val)==N_VAL: break
        if len(train)!=N_TRAIN or len(val)!=N_VAL: raise ValueError('Faltan pares train o validación')
        return train,val,test

    def reference_scores(model,rows):
        with torch.no_grad(),model.disable_adapter():
            for row in rows:
                c,r=row['chosen_enc'],row['rejected_enc']
                row['ref_chosen']=float(sequence_logp(model,c['ids'],c['start']))
                row['ref_rejected']=float(sequence_logp(model,r['ids'],r['start']))
                if not math.isfinite(row['ref_chosen']+row['ref_rejected']): raise ValueError('Referencia no finita')

    def reference_probe(model,row):
        # Distribución completa de un estado fijo, no solo el token elegido.
        c=row['chosen_enc']; x=torch.tensor([c['ids']],dtype=torch.long,device='cuda')
        with torch.no_grad(),model.disable_adapter():
            return model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).logits[0,c['start']-1].float().cpu()

    def evaluate(model,rows):
        measures=[]
        with torch.no_grad():
            for row in rows:
                c,r=row['chosen_enc'],row['rejected_enc']
                pc=float(sequence_logp(model,c['ids'],c['start'])); pr=float(sequence_logp(model,r['ids'],r['start']))
                implicit_c=BETA*(pc-row['ref_chosen']); implicit_r=BETA*(pr-row['ref_rejected'])
                margin=implicit_c-implicit_r
                measures.append({'prompt_hash':row['prompt_hash'],'chosen_logp':pc,'rejected_logp':pr,'margin':margin,
                                 'chosen_implicit_reward':implicit_c,'rejected_implicit_reward':implicit_r,
                                 'chosen_length':c['response_tokens'],'rejected_length':r['response_tokens'],
                                 'loss':float(np.logaddexp(0.,-margin))})
        acc=sum(1 if x['margin']>0 else .5 if x['margin']==0 else 0 for x in measures)/len(measures)
        return {'pairs':len(measures),'accuracy_with_ties_half':acc,
                'mean_chosen_logp':sum(x['chosen_logp'] for x in measures)/len(measures),
                'mean_rejected_logp':sum(x['rejected_logp'] for x in measures)/len(measures),
                'mean_chosen_implicit_reward':sum(x['chosen_implicit_reward'] for x in measures)/len(measures),
                'mean_rejected_implicit_reward':sum(x['rejected_implicit_reward'] for x in measures)/len(measures),
                'mean_margin':sum(x['margin'] for x in measures)/len(measures),
                'mean_chosen_length':sum(x['chosen_length'] for x in measures)/len(measures),
                'mean_rejected_length':sum(x['rejected_length'] for x in measures)/len(measures),
                'mean_loss':sum(x['loss'] for x in measures)/len(measures),'rows':measures}

    def generate(model,tok,rows):
        result=[]
        end_ids={tok.convert_tokens_to_ids('<|im_end|>'),tok.convert_tokens_to_ids('<|endoftext|>')}
        if None in end_ids or len(end_ids)!=2: raise ValueError('Faltan los tokens de terminación')
        with torch.inference_mode():
            for row in rows:
                prefix=unpack_ids(tok.apply_chat_template([{'role':'user','content':row['prompt']}],tokenize=True,add_generation_prompt=True))
                if len(prefix)+NEW_TOKENS>MAX_CONTEXT: raise ValueError('Prompt de evaluación excede el horizonte')
                prompt_seed=(SEED+1+int(row['prompt_hash'][:16],16))%(2**63-1)
                generator=torch.Generator(device='cuda').manual_seed(prompt_seed)
                actions=[]
                for _ in range(NEW_TOKENS):
                    x=torch.tensor([prefix+actions],device='cuda')
                    logits=model(input_ids=x,use_cache=False).logits[0,-1].float()
                    action=int(torch.multinomial(logits.softmax(-1),1,generator=generator)); actions.append(action)
                    if action in end_ids: break
                result.append({'prompt_hash':row['prompt_hash'],'prompt':row['prompt'],'seed':prompt_seed,'ids':actions,
                               'text':tok.decode(actions,skip_special_tokens=True,clean_up_tokenization_spaces=False),
                               'ended_with':tok.convert_ids_to_tokens(actions[-1]) if actions[-1] in end_ids else 'límite'})
        return result

    def score_external(test,generated):
        meta=json.loads((REWARD/'reward-meta.json').read_text(encoding='utf-8'))
        if file_hash(REWARD/meta['head_file'])!=meta['head_sha256'] or file_hash(REWARD/meta['adapter']/'adapter_model.safetensors')!=meta['adapter_sha256']:
            raise ValueError('Las huellas del reward model no coinciden')
        snap=Path(snapshot_download(meta['model'],revision=meta['revision'],local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
        if hash_files(snap)!=meta['weights_sha256']: raise ValueError('Pesos base del reward model no coinciden')
        tok=AutoTokenizer.from_pretrained(REWARD/meta['adapter'],local_files_only=True)
        base=AutoModel.from_pretrained(meta['model'],revision=meta['revision'],dtype=torch.float32,local_files_only=OFFLINE).to('cuda')
        model=PeftModel.from_pretrained(base,REWARD/meta['adapter']).eval()
        weight=load_file(str(REWARD/meta['head_file']),device='cpu')['weight'].to('cuda').float()
        def score(q,a):
            if any(s and s in q+a for s in tok.all_special_tokens): raise ValueError('Grafía de control en contenido')
            ids=unpack_ids(tok.apply_chat_template([{'role':'user','content':q},{'role':'assistant','content':a}],tokenize=True,add_generation_prompt=False))
            if len(ids)>meta['max_context']: raise ValueError('Respuesta completa excede contexto del RM')
            x=torch.tensor([ids],device='cuda'); h=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).last_hidden_state[0,-1].float()
            v=float((weight@h).item())
            if not math.isfinite(v): raise ValueError('Recompensa no finita')
            return v
        with torch.inference_mode():
            pairs=[]
            for r in test:
                try:
                    pairs.append({'prompt_hash':r['prompt_hash'],'chosen':score(r['prompt'],r['chosen']),
                                  'rejected':score(r['prompt'],r['rejected'])})
                except ValueError as exc:
                    pairs.append({'prompt_hash':r['prompt_hash'],'chosen':None,'rejected':None,'unavailable':str(exc)})
            for samples in generated.values():
                for r in samples:
                    try: r['reward']=score(r['prompt'],r['text'])
                    except ValueError as exc: r['reward']=None; r['reward_unavailable']=str(exc)
        del weight,model,base,tok; gc.collect(); torch.cuda.empty_cache()
        return pairs,generated


    # La definición de datos, máscara y referencia anterior procede de la lección m20-l20.
    from transformers import BitsAndBytesConfig
    OUT=Path(os.getenv('ORYON_BENCH_DIR','./oryon-preference-benchmark'))
    SEEDS=[2101] if QUICK else [2101,2102,2103]
    POLICY_DTYPE=torch.bfloat16 if QUICK else torch.float32
    METHODS=['dpo','ipo','kto','simpo','orpo']
    GRIDS={'dpo':[.1,.3], 'ipo':[.1,.3], 'kto':[.1,.3], 'simpo':[1.,2.], 'orpo':[.1,.3]}
    JUDGE='Qwen/Qwen2.5-0.5B-Instruct' if QUICK else 'Qwen/Qwen2.5-3B-Instruct'
    JUDGE_REV='7ae557604adf67be50417f59c2c2f167def9a775' if QUICK else 'aa8e72537993ba99e69dfaafa59ed015b17504d1'

    def objective(method,pc,pr,rc,rr,lc,lr,strength,z=None):
        if method=='dpo': return F.softplus(-strength*((pc-rc)-(pr-rr)))
        if method=='ipo': return ((pc-rc)-(pr-rr)-1/(2*strength))**2
        if method=='kto':
            if z is None: raise ValueError('KTO necesita el punto de referencia')
            z=z.detach().clamp_min(0.)
            return (torch.sigmoid(strength*(z-(pc-rc)))+torch.sigmoid(strength*((pr-rr)-z)))/2
        if method=='simpo': return F.softplus(1.-strength*(pc/lc-pr/lr))
        if method=='orpo':
            c,r=pc/lc,pr/lr
            if bool((c>=0).item()) or bool((r>=0).item()): raise ValueError('La log-probabilidad media debe ser negativa')
            oc=c-torch.log(-torch.expm1(c)); odds_r=r-torch.log(-torch.expm1(r))
            return -c+strength*F.softplus(-(oc-odds_r))
        raise ValueError('Método desconocido')

    def policy_model(seed):
        torch.manual_seed(seed); torch.cuda.manual_seed_all(seed)
        base=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=POLICY_DTYPE,local_files_only=OFFLINE).to('cuda')
        base.config.use_cache=False
        model=get_peft_model(base,LoraConfig(r=8,lora_alpha=16,lora_dropout=0.,bias='none',task_type='CAUSAL_LM',
                                             target_modules=['q_proj','k_proj','v_proj','o_proj'])).eval()
        params=[p for name,p in model.named_parameters() if p.requires_grad and 'lora_' in name]
        if not params or len(params)!=sum(p.requires_grad for p in model.parameters()): raise ValueError('Solo LoRA debe ser entrenable')
        return base,model,params

    def common_validation(model,rows):
        scores=[]
        with torch.no_grad():
            for row in rows:
                a,b=row['chosen_enc'],row['rejected_enc']
                c=float(sequence_logp(model,a['ids'],a['start']))/a['response_tokens']
                r=float(sequence_logp(model,b['ids'],b['start']))/b['response_tokens']
                scores.append(1. if c>r else .5 if c==r else 0.)
        return sum(scores)/len(scores)

    def crossed(tok,first,other):
        # Salidas del siguiente prompt con el prompt actual: estimador KTO sesgado.
        row={'prompt':first['prompt'],'chosen':other['chosen'],'rejected':other['rejected']}
        return encode_pair(tok,row)

    def train_run(tok,train,val,method,strength,seed):
        base,model,params=policy_model(seed)
        opt=torch.optim.AdamW(params,lr=1e-5)
        cost={'training_input_tokens':0,'training_response_tokens':0,'kto_cross_input_tokens':0,
              'reference_forward_input_tokens':0,'updates':0}
        if method=='kto':
            mismatch=[]
            for i,row in enumerate(train):
                pair=None
                for offset in range(1,len(train)):
                    try: pair=crossed(tok,row,train[(i+offset)%len(train)]); break
                    except ValueError: continue
                if pair is None: raise ValueError('No hay respuesta cruzada que quepa sin truncar')
                a,b=pair
                with torch.no_grad(),model.disable_adapter():
                    ar=float(sequence_logp(model,a['ids'],a['start'])); br=float(sequence_logp(model,b['ids'],b['start']))
                mismatch.append((a,b,ar,br))
                cost['reference_forward_input_tokens']+=len(a['ids'])+len(b['ids'])
        for step in range(UPDATES):
            row=train[step%len(train)]; a,b=row['chosen_enc'],row['rejected_enc']
            opt.zero_grad(set_to_none=True)
            pc=sequence_logp(model,a['ids'],a['start']); pr=sequence_logp(model,b['ids'],b['start'])
            z=None
            if method=='kto':
                ca,cb,ra,rb=mismatch[step%len(train)]
                with torch.no_grad():
                    z=((sequence_logp(model,ca['ids'],ca['start'])-ra)+(sequence_logp(model,cb['ids'],cb['start'])-rb))/2
                cost['kto_cross_input_tokens']+=len(ca['ids'])+len(cb['ids'])
            loss=objective(method,pc,pr,row['ref_chosen'],row['ref_rejected'],a['response_tokens'],b['response_tokens'],strength,z)
            if not torch.isfinite(loss): raise ValueError('Pérdida no finita')
            loss.backward(); torch.nn.utils.clip_grad_norm_(params,1.); opt.step()
            cost['training_input_tokens']+=len(a['ids'])+len(b['ids'])
            cost['training_response_tokens']+=a['response_tokens']+b['response_tokens']; cost['updates']+=1
        validation=common_validation(model,val)
        cost['validation_input_tokens']=sum(len(r['chosen_enc']['ids'])+len(r['rejected_enc']['ids']) for r in val)
        directory=OUT/f'{method}-{strength:g}-{seed}'; directory.mkdir(parents=True,exist_ok=True)
        model.save_pretrained(directory,safe_serialization=True)
        result={'method':method,'strength':strength,'seed':seed,'validation_accuracy':validation,'cost':cost,
                'adapter':directory.name,'adapter_sha256':file_hash(directory/'adapter_model.safetensors')}
        del pc,pr,loss,opt,model,base,params; gc.collect(); torch.cuda.empty_cache()
        return result

    def sample_one(model,tok,row,seed):
        prefix=unpack_ids(tok.apply_chat_template([{'role':'user','content':row['prompt']}],tokenize=True,add_generation_prompt=True))
        if len(prefix)+NEW_TOKENS>MAX_CONTEXT: raise ValueError('Prompt sin espacio para generar')
        local=(seed+int(row['prompt_hash'][:16],16))%(2**63-1)
        generator=torch.Generator(device='cuda').manual_seed(local); tokens=[]
        end={tok.convert_tokens_to_ids('<|im_end|>'),tok.convert_tokens_to_ids('<|endoftext|>')}
        with torch.inference_mode():
            for _ in range(NEW_TOKENS):
                x=torch.tensor([prefix+tokens],device='cuda')
                logits=model(input_ids=x,use_cache=False).logits[0,-1].float()
                token=int(torch.multinomial(logits.softmax(-1),1,generator=generator)); tokens.append(token)
                if token in end: break
        return {'prompt_hash':row['prompt_hash'],'prompt':row['prompt'],'tokens':tokens,
                'generation_input_tokens':len(tokens)*len(prefix)+len(tokens)*(len(tokens)-1)//2,
                'text':tok.decode(tokens,skip_special_tokens=True,clean_up_tokenization_spaces=False),
                'ended_with':tok.convert_ids_to_tokens(tokens[-1]) if tokens[-1] in end else 'límite','seed':local}

    def rollout_all(tok,test,chosen):
        samples=[]
        for seed in SEEDS:
            base,model,_=policy_model(seed)
            with model.disable_adapter():
                for row in test:
                    item=sample_one(model,tok,row,seed); item.update({'method':'base','training_seed':seed}); samples.append(item)
            del model,base; gc.collect(); torch.cuda.empty_cache()
        for run in chosen:
            base=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,dtype=POLICY_DTYPE,local_files_only=OFFLINE).to('cuda')
            model=PeftModel.from_pretrained(base,OUT/run['adapter']).eval()
            for row in test:
                item=sample_one(model,tok,row,run['seed']); item.update({'method':run['method'],'training_seed':run['seed']}); samples.append(item)
            del model,base; gc.collect(); torch.cuda.empty_cache()
        return samples

    def reward_all(samples):
        meta=json.loads((REWARD/'reward-meta.json').read_text(encoding='utf-8'))
        if file_hash(REWARD/meta['head_file'])!=meta['head_sha256'] or file_hash(REWARD/meta['adapter']/'adapter_model.safetensors')!=meta['adapter_sha256']:
            raise ValueError('Huellas del RM incoherentes')
        snapshot=Path(snapshot_download(meta['model'],revision=meta['revision'],local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
        if hash_files(snapshot)!=meta['weights_sha256']: raise ValueError('Base del RM distinta')
        tok=AutoTokenizer.from_pretrained(REWARD/meta['adapter'],local_files_only=True)
        base=AutoModel.from_pretrained(meta['model'],revision=meta['revision'],dtype=torch.float32,local_files_only=OFFLINE).to('cuda')
        model=PeftModel.from_pretrained(base,REWARD/meta['adapter']).eval()
        weight=load_file(str(REWARD/meta['head_file']),device='cpu')['weight'].to('cuda').float()
        calls=0; input_tokens=0
        with torch.inference_mode():
            for item in samples:
                try:
                    if any(s and s in item['prompt']+item['text'] for s in tok.all_special_tokens): raise ValueError('Grafía de control')
                    ids=unpack_ids(tok.apply_chat_template([{'role':'user','content':item['prompt']},{'role':'assistant','content':item['text']}],tokenize=True,add_generation_prompt=False))
                    if len(ids)>meta['max_context']: raise ValueError('Respuesta excede contexto del RM')
                    x=torch.tensor([ids],device='cuda'); calls+=1; input_tokens+=len(ids)
                    h=model(input_ids=x,attention_mask=torch.ones_like(x),use_cache=False).last_hidden_state[0,-1].float()
                    value=float((weight@h).item())
                    if not math.isfinite(value): raise ValueError('Recompensa no finita')
                    item['reward']=value
                except ValueError as exc: item['reward']=None; item['reward_unavailable']=str(exc)
        del model,base,weight,tok; gc.collect(); torch.cuda.empty_cache()
        return {'metadata_sha256':file_hash(REWARD/'reward-meta.json'),'head_sha256':meta['head_sha256'],
                'adapter_sha256':meta['adapter_sha256'],'forward_calls':calls,'input_tokens':input_tokens}

    def judge_all(samples):
        if not torch.cuda.is_bf16_supported(): raise RuntimeError('El juez necesita CUDA con bfloat16')
        try: import bitsandbytes as bnb
        except ImportError as exc: raise RuntimeError('Instala bitsandbytes compatible con CUDA para el juez NF4') from exc
        tok=AutoTokenizer.from_pretrained(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE)
        labels=[tok.encode(c,add_special_tokens=False) for c in ('A','B')]
        if any(len(x)!=1 for x in labels) or labels[0][0]==labels[1][0]: raise ValueError('El juez no tiene A/B de un token distinto')
        snapshot=Path(snapshot_download(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
        weights=hash_files(snapshot)
        if not weights: raise ValueError('No hay pesos safetensors del juez')
        quant=BitsAndBytesConfig(load_in_4bit=True,bnb_4bit_quant_type='nf4',bnb_4bit_use_double_quant=True,
                                 bnb_4bit_compute_dtype=torch.bfloat16)
        model=AutoModelForCausalLM.from_pretrained(JUDGE,revision=JUDGE_REV,dtype=torch.bfloat16,
                 quantization_config=quant,local_files_only=OFFLINE,device_map={'':0}).eval()
        layers=[m for m in model.modules() if isinstance(m,bnb.nn.Linear4bit)]
        if not layers or any(m.weight.quant_state is None or m.weight.quant_state.quant_type!='nf4'
                             or not m.weight.quant_state.nested for m in layers):
            raise ValueError('El juez no usa NF4 con doble cuantización')
        layer_count=len(layers)
        base={(x['training_seed'],x['prompt_hash']):x for x in samples if x['method']=='base'}
        calls=0; input_tokens=0
        with torch.inference_mode():
            for item in samples:
                if item['method']=='base': continue
                baseline=base[(item['training_seed'],item['prompt_hash'])]['text']; logits=[]
                try:
                    for first,second in ((item['text'],baseline),(baseline,item['text'])):
                        content=('Choose the better answer to the user request. Reply with A or B only.\n'
                                 'User request: '+item['prompt']+'\nAnswer A:\n'+first+'\nAnswer B:\n'+second)
                        if any(s and s in content for s in tok.all_special_tokens): raise ValueError('Grafía de control')
                        ids=unpack_ids(tok.apply_chat_template([{'role':'user','content':content}],tokenize=True,add_generation_prompt=True))
                        if len(ids)>1024: raise ValueError('Par excede contexto del juez')
                        calls+=1; input_tokens+=len(ids)
                        p=model(input_ids=torch.tensor([ids],device='cuda'),use_cache=False).logits[0,-1].float()
                        logits.append(float(p[labels[0][0]]-p[labels[1][0]]))
                        if not math.isfinite(logits[-1]): raise ValueError('Salida no finita del juez')
                    item['judge_margin']=(logits[0]-logits[1])/2
                    item['judge_order_logits']=logits
                except ValueError as exc: item['judge_margin']=None; item['judge_unavailable']=str(exc)
        del layers,model,tok; gc.collect(); torch.cuda.empty_cache()
        return weights,calls,input_tokens,layer_count,str(bnb.__version__)

    def paired_bootstrap(samples,method,metric='judge_margin',iterations=1000):
        ref={(x['training_seed'],x['prompt_hash']):x for x in samples if x['method']=='dpo'}
        other={(x['training_seed'],x['prompt_hash']):x for x in samples if x['method']==method}
        keys=sorted(k for k in ref.keys() & other.keys() if ref[k].get(metric) is not None and other[k].get(metric) is not None)
        differences={k:other[k][metric]-ref[k][metric] for k in keys}
        seed_ids=sorted({k[0] for k in keys}); prompt_ids=sorted({k[1] for k in keys})
        all_values=list(differences.values())
        if not all_values: return {'mean':None,'interval':None,'seeds':0,'paired':0}
        average=sum(all_values)/len(all_values)
        if len(seed_ids)<2: return {'mean':average,'interval':None,'seeds':len(seed_ids),'paired':len(all_values)}
        randomizer=random.Random(210121); estimates=[]
        for _ in range(iterations):
            drawn_seeds=[randomizer.choice(seed_ids) for _ in seed_ids]
            drawn_prompts=[randomizer.choice(prompt_ids) for _ in prompt_ids]
            sampled=[differences[(s,p)] for s in drawn_seeds for p in drawn_prompts if (s,p) in differences]
            if sampled: estimates.append(sum(sampled)/len(sampled))
        if not estimates: return {'mean':average,'interval':None,'seeds':len(seed_ids),'paired':len(all_values)}
        return {'mean':average,'interval':[float(x) for x in np.quantile(estimates,[.025,.975])],
                'seeds':len(seed_ids),'paired':len(all_values),'resamples':len(estimates),'bootstrap_seed':210121,
                'resampling':'semillas y prompts cruzados; mismos prompts remuestreados entre semillas'}

    def summarize_samples(samples):
        summary={}
        for method in ['base']+METHODS:
            rows=[x for x in samples if x['method']==method]
            rewards=[x['reward'] for x in rows if x.get('reward') is not None]
            margins=[x['judge_margin'] for x in rows if x.get('judge_margin') is not None]
            summary[method]={'samples':len(rows),'mean_tokens':sum(len(x['tokens']) for x in rows)/len(rows) if rows else None,
                             'reward_mean':sum(rewards)/len(rewards) if rewards else None,'reward_scored':len(rewards),
                             'judge_mean_margin':sum(margins)/len(margins) if margins else None,
                             'judge_wins_with_ties_half':sum(1 if x>0 else .5 if x==0 else 0 for x in margins)/len(margins) if margins else None,
                             'judge_scored':len(margins)}
        return summary

    def main():
        if not torch.cuda.is_available(): raise RuntimeError('El benchmark requiere CUDA')
        OUT.mkdir(parents=True,exist_ok=True)
        random.seed(2101); np.random.seed(2101); torch.manual_seed(2101); torch.cuda.manual_seed_all(2101)
        prior_path=REWARD/'reward-report.json'; prior=json.loads(prior_path.read_text(encoding='utf-8'))
        tok=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=OFFLINE)
        train,val,test=collect_pairs(tok,prior)
        snapshot=Path(snapshot_download(MODEL,revision=REV,local_files_only=OFFLINE,allow_patterns=['*.safetensors','tokenizer.json','tokenizer_config.json']))
        weights=hash_files(snapshot); tokenizers={n:file_hash(snapshot/n) for n in ('tokenizer.json','tokenizer_config.json')}
        if not weights: raise ValueError('Faltan pesos base')
        reference_input_tokens=sum(len(r['chosen_enc']['ids'])+len(r['rejected_enc']['ids']) for r in train+val+test)
        base,model,_=policy_model(2101)
        reference_scores(model,train+val+test)
        del model,base; gc.collect(); torch.cuda.empty_cache()
        runs=[]
        for seed in SEEDS:
            for method in METHODS:
                for strength in (GRIDS[method][:1] if QUICK else GRIDS[method]):
                    runs.append(train_run(tok,train,val,method,strength,seed))
                    print(method,'semilla',seed,'hiperparámetro',strength,'validación',runs[-1]['validation_accuracy'],flush=True)
        selected=[]
        for seed in SEEDS:
            for method in METHODS:
                candidates=[r for r in runs if r['seed']==seed and r['method']==method]
                selected.append(max(candidates,key=lambda r:r['validation_accuracy']))
        samples=rollout_all(tok,test,selected)
        reward=reward_all(samples); judge_weights,judge_calls,judge_tokens,judge_layers,bnb_version=judge_all(samples)
        intervals={method:paired_bootstrap(samples,method) for method in METHODS if method!='dpo'}
        reward_intervals={method:paired_bootstrap(samples,method,'reward') for method in METHODS if method!='dpo'}
        source=({'kind':'JSONL local sin verificar','sha256':file_hash(LOCAL)} if LOCAL else {'kind':'Hugging Face','id':DATA,'revision':DATA_REV})
        report={'quick':QUICK,'seeds':SEEDS,'model':MODEL,'revision':REV,'policy_dtype':str(POLICY_DTYPE),'weights_sha256':weights,'tokenizer_sha256':tokenizers,
                'source':source,'reward':reward,'judge':{'id':JUDGE,'revision':JUDGE_REV,'weights_sha256':judge_weights,
                           'quantization':'NF4 con doble cuantización; cómputo bfloat16','nf4_layers':judge_layers,
                           'bitsandbytes_version':bnb_version,'protocol':'A/B en ambos órdenes; margen de logits, no verdad humana'},
                'split_prompt_hashes':{'train':[r['prompt_hash'] for r in train],'validation':[r['prompt_hash'] for r in val],'test':[r['prompt_hash'] for r in test]},
                'sampling':{'temperature':1,'top_k':None,'top_p':None,'max_new_tokens':NEW_TOKENS,'shared_prompt_seed':True},
                'shared_cost':{'reference_input_tokens':reference_input_tokens,
                               'reference_note':'Precomputación compartida para todos; los métodos sin referencia no necesitan este coste.',
                               'generated_tokens':sum(len(s['tokens']) for s in samples),
                               'generation_input_tokens':sum(s['generation_input_tokens'] for s in samples),
                               'judge_forward_calls':judge_calls,'judge_input_tokens':judge_tokens,
                               'note':'Contadores de tokens y llamadas, no FLOPs ni tiempo medidos.'},
                'runs':runs,'selected':selected,'samples':samples,'summary':summarize_samples(samples),
                'paired_judge_vs_dpo':intervals,'paired_reward_vs_dpo':reward_intervals,
                'validation_rule':'exactitud de log-probabilidad media de elegida frente a rechazada; desempate por primer parámetro',
                'limits':'Una muestra por prompt y semilla; juez automático sesgado, test pequeño y sin control de contaminación aproximada. Pasos iguales no implican FLOPs iguales; KTO usa muestras cruzadas y stop-gradient.'}
        write_json(OUT/'benchmark-report.json',report)
        print('Resumen:',json.dumps(report['summary'],ensure_ascii=False),flush=True)
        print('Informe:',OUT/'benchmark-report.json','comparaciones pareadas:',intervals,flush=True)

    if __name__=='__main__': main()
