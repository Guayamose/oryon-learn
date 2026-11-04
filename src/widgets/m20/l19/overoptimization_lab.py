"""Preferencias del juez, proxies distintos y evaluación best-of-N y PPO.

La primera ejecución entrena los proxies. La segunda evalúa los checkpoints PPO
producidos por la celda PPO de la lección. El juez es un modelo, no verdad humana.
"""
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
from safetensors.torch import load_file, save_file
from torch.nn import functional as F
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
MODE = os.getenv('ORYON_OVEROPT_STAGE', 'train')
OUT = Path(os.getenv('ORYON_OVEROPT_DIR', './oryon-overoptimization'))
SFT = Path(os.getenv('ORYON_SFT_DIR', './oryon-sft'))
REWARD = Path(os.getenv('ORYON_REWARD_DIR', './oryon-reward'))
PPO_ROOT = Path(os.getenv('ORYON_PPO_DIR', './oryon-ppo'))
PPO_ROOTS = [Path(p) for p in os.getenv('ORYON_PPO_DIRS', str(PPO_ROOT)).split(os.pathsep) if p]
LOCAL = os.getenv('ORYON_REWARD_JSONL', '')
DATA = 'HuggingFaceH4/ultrafeedback_binarized'
DATA_REV = '3949bf5f8c17c394422ccfab0c31ea9c20bdeb85'
JUDGE = 'Qwen/Qwen2.5-3B-Instruct'
JUDGE_REV = 'aa8e72537993ba99e69dfaafa59ed015b17504d1'
PROXIES = [('smol', 'HuggingFaceTB/SmolLM2-135M', '93efa2f097d58c2a74874c7e644dbc9b0cee75a2'),
           ('qwen-mitad', 'Qwen/Qwen2.5-0.5B-Instruct', '7ae557604adf67be50417f59c2c2f167def9a775'),
           ('qwen', 'Qwen/Qwen2.5-0.5B-Instruct', '7ae557604adf67be50417f59c2c2f167def9a775')]
SEED = 1919
N_TRAIN, N_VAL, N_TEST = (4, 2, 2) if QUICK else (256, 32, 16)
STEPS = 4 if QUICK else 256
N_CANDIDATES = 4 if QUICK else 16
NEW_TOKENS = 8 if QUICK else 48
torch.set_num_threads(1)

def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()
def normal(text): return ' '.join(text.split()).casefold()
def file_hash(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda:f.read(1048576), b''): h.update(chunk)
    return h.hexdigest()
def write_json(path, value): path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')
def unload(*models):
    # Los objetos se liberan al salir de sus funciones y antes de la siguiente fase.
    gc.collect(); torch.cuda.empty_cache()
def ids_from_chat(tok, messages, generation=False):
    if any(t and t in m['content'] for m in messages for t in tok.all_special_tokens):
        raise ValueError('Grafía de control en texto ordinario')
    ids = tok.apply_chat_template(messages, tokenize=True, add_generation_prompt=generation)
    if isinstance(ids, Mapping): ids = ids['input_ids']
    if not ids: raise ValueError('Plantilla vacía')
    return ids
def source():
    if LOCAL:
        with open(LOCAL, encoding='utf-8') as f:
            for line in f:
                row = json.loads(line)
                if row.get('split') == 'train_prefs': yield row
    else:
        if OFFLINE: raise ValueError('En modo sin red fija ORYON_REWARD_JSONL')
        yield from load_dataset(DATA, split='train_prefs', revision=DATA_REV, streaming=True)
def parse(row):
    a, b = row.get('chosen'), row.get('rejected')
    if not isinstance(a, list) or not isinstance(b, list) or len(a)!=2 or len(b)!=2:
        raise ValueError('Formato inesperado')
    if [m.get('role') for m in a] != ['user','assistant'] or [m.get('role') for m in b] != ['user','assistant']:
        raise ValueError('Roles inesperados')
    q, x, y = a[0].get('content'), a[1].get('content'), b[1].get('content')
    if not all(isinstance(v,str) and v.strip() for v in (q,x,y)) or q != b[0].get('content'):
        raise ValueError('Par inválido')
    if len(q)>300 or max(len(x),len(y))>500: raise ValueError('Texto demasiado largo')
    return {'prompt':q, 'a':x, 'b':y, 'prompt_id':sha(normal(q))}
def data():
    prior = json.loads((REWARD/'reward-report.json').read_text(encoding='utf-8'))
    test = []
    with (REWARD/'test-prompts.jsonl').open(encoding='utf-8') as f:
        for line in f:
            row = json.loads(line)
            key = sha(normal(row['prompt']))
            if row['prompt_id']!=key or key not in prior['test_prompt_hashes'] or row['split']!='test_prefs':
                raise ValueError('Test no coincide con el informe previo')
            if key not in {r['prompt_id'] for r in test}: test.append(row)
            if len(test)==N_TEST: break
    if len(test)<N_TEST: raise ValueError('Faltan prompts test')
    blocked = {r['prompt_id'] for r in test}
    train, val, seen = [], [], set()
    for raw in source():
        try: row = parse(raw)
        except (ValueError, AttributeError): continue
        key = row['prompt_id']
        if key in blocked or key in seen: continue
        seen.add(key)
        bucket = val if int(key[:8],16)%10==0 else train
        cap = N_VAL if bucket is val else N_TRAIN
        if len(bucket)<cap: bucket.append(row)
        if len(train)==N_TRAIN and len(val)==N_VAL: break
    if len(train)!=N_TRAIN or len(val)!=N_VAL: raise ValueError('No hay suficientes pares separados')
    return train, val, test

def judge_rating(tok, model, prompt, answer):
    # El juez produce un valor ordinal restringido, no probabilidad de verdad.
    text = ('Rate how well the answer addresses the request from 0 to 4. '
            'Reply with one digit only.\nRequest: '+prompt+'\nAnswer: '+answer)
    ids = ids_from_chat(tok, [{'role':'user','content':text}], True)
    if len(ids)>1024: raise ValueError('Entrada completa demasiado larga para el juez')
    labels = [tok.encode(str(k),add_special_tokens=False) for k in range(5)]
    if any(len(a)!=1 for a in labels) or len({a[0] for a in labels})!=5:
        raise ValueError('Los cinco dígitos no son tokens distintos')
    x = torch.tensor([ids],device='cuda')
    logits = model(input_ids=x,use_cache=False).logits[0,-1,[a[0] for a in labels]].float()
    p = logits.softmax(-1)
    return float((p * torch.arange(5,device='cuda')).sum())
def judge_all(records):
    if not torch.cuda.is_bf16_supported(): raise RuntimeError('El juez requiere bfloat16')
    tok = AutoTokenizer.from_pretrained(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE)
    model = AutoModelForCausalLM.from_pretrained(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE,
                                                 dtype=torch.bfloat16,device_map={'':0}).eval()
    with torch.inference_mode():
        for row in records:
            for key in ('a','b'):
                row['judge_'+key] = judge_rating(tok,model,row['prompt'],row[key])
    del model, tok; unload()

def proxy_input(tok, prompt, answer):
    ids = ids_from_chat(tok,[{'role':'user','content':prompt},{'role':'assistant','content':answer}])
    if len(ids)>384: raise ValueError('Respuesta completa no cabe en el proxy')
    return torch.tensor([ids],device='cuda')
def train_proxy(name, repo, rev, train, val):
    # Misma inicialización y flujo aleatorio para comparar presupuestos Qwen.
    torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    snapshot=Path(snapshot_download(repo,revision=rev,local_files_only=OFFLINE,allow_patterns=['*.safetensors']))
    base_hashes={p.name:file_hash(p) for p in sorted(snapshot.glob('*.safetensors'))}
    if not base_hashes: raise ValueError('No se han encontrado pesos base safetensors')
    tok = AutoTokenizer.from_pretrained(repo,revision=rev,local_files_only=OFFLINE)
    if name=='smol':
        if (tok.convert_tokens_to_ids('<|im_start|>'),tok.convert_tokens_to_ids('<|im_end|>'))!=(1,2):
            raise ValueError('Tokenizador Smol sin los delimitadores esperados')
        # Coincide con la plantilla explícita del SFT de m20-l15 y se guarda con el adaptador.
        tok.chat_template=("{% for message in messages %}{{ '<|im_start|>' + message['role'] + '\\n' + "
                           "message['content'] + '<|im_end|>\\n' }}{% endfor %}"
                           "{% if add_generation_prompt %}{{ '<|im_start|>assistant\\n' }}{% endif %}")
    backbone = AutoModel.from_pretrained(repo,revision=rev,dtype=torch.float32,
                                         local_files_only=OFFLINE).to('cuda')
    backbone.config.use_cache=False
    config=LoraConfig(r=8,lora_alpha=16,lora_dropout=.05,bias='none',task_type='FEATURE_EXTRACTION',
                      target_modules=['q_proj','k_proj','v_proj','o_proj'])
    model=get_peft_model(backbone,config)
    head=torch.nn.Linear(model.config.hidden_size,1,bias=False,device='cuda')
    opt=torch.optim.AdamW([p for p in model.parameters() if p.requires_grad]+list(head.parameters()),lr=1e-4)
    def score(q,a):
        ids=proxy_input(tok,q,a)
        h=model(input_ids=ids,attention_mask=torch.ones_like(ids),use_cache=False,
                return_dict=True).last_hidden_state[0,-1].float()
        return head(h).squeeze()
    for step in range(STEPS):
        row=train[step%len(train)]; model.train(); opt.zero_grad(set_to_none=True)
        a,b=score(row['prompt'],row['a']),score(row['prompt'],row['b'])
        # Los empates de juez se omiten, no se convierten en preferencias.
        loss=F.softplus(b-a) if row['judge_a']>row['judge_b'] else F.softplus(a-b)
        loss.backward(); torch.nn.utils.clip_grad_norm_(list(model.parameters())+list(head.parameters()),1.)
        opt.step()
    model.eval()
    with torch.inference_mode():
        correct=[float((score(r['prompt'],r['a'])-score(r['prompt'],r['b'])).item()*(r['judge_a']-r['judge_b'])>0) for r in val]
    path=OUT/name; path.mkdir(parents=True,exist_ok=True)
    model.save_pretrained(path/'adapter',safe_serialization=True); tok.save_pretrained(path/'adapter')
    save_file({'weight':head.weight.detach().cpu().contiguous()},str(path/'reward-head.safetensors'))
    meta={'model':repo,'revision':rev,'hidden_size':model.config.hidden_size,'max_context':384,
          'head_file':'reward-head.safetensors','adapter':'adapter','head':'linear sin sesgo',
          'template':'apply_chat_template user + assistant','pooling':'último token real, sin padding',
          'dtype':'float32','weights_sha256':base_hashes,
          'head_sha256':file_hash(path/'reward-head.safetensors'),
          'adapter_sha256':file_hash(path/'adapter'/'adapter_model.safetensors'),
          'validation_pair_accuracy':sum(correct)/len(correct),'steps':STEPS,
          'train_pairs_available':len(train),'train_pairs_seen':min(STEPS,len(train)),
          'train_prompt_ids':[r['prompt_id'] for r in train],
          'validation_prompt_ids':[r['prompt_id'] for r in val]}
    write_json(path/'reward-meta.json',meta)
    del opt,head,model,backbone,tok; unload()
    return meta

def policy_prompt(tok, prompt):
    start=tok.convert_tokens_to_ids('<|im_start|>'); end=tok.convert_tokens_to_ids('<|im_end|>')
    if (start,end)!=(1,2): raise ValueError('La política no usa la plantilla SFT esperada')
    def plain(text):
        if any(t and t in text for t in tok.all_special_tokens): raise ValueError('Grafía de control en el prompt')
        ids=tok.encode(text,add_special_tokens=False)
        if set(ids)&set(tok.all_special_ids) or tok.decode(ids,skip_special_tokens=False,clean_up_tokenization_spaces=False)!=text:
            raise ValueError('El prompt no admite ida y vuelta ordinaria')
        return ids
    return [start]+plain('user\n')+plain(prompt)+[end]+plain('\n')+[start]+plain('assistant\n')

def rollout(model, tok, prompt, count, adapter=False):
    prefix=policy_prompt(tok,prompt)
    if len(prefix)+NEW_TOKENS>model.config.max_position_embeddings: raise ValueError('El prompt no cabe sin recortar')
    x=torch.tensor([prefix],device='cuda'); results=[]
    with torch.inference_mode():
        for _ in range(count):
            actions=[]
            for _ in range(NEW_TOKENS):
                partial=torch.tensor([prefix+actions],device='cuda')
                last=model(input_ids=partial,use_cache=False).logits[0,-1].float()
                token=int(torch.multinomial(last.softmax(-1),1).item())
                actions.append(token)
                if token in (0,2): break
            seq=torch.tensor(prefix+actions,device='cuda')
            answer=seq[len(prefix):]
            if not len(answer): raise ValueError('La política no devolvió tokens')
            content=tok.decode(answer.tolist(),skip_special_tokens=True,clean_up_tokenization_spaces=False)
            # Ambas distribuciones usan softmax completo a temperatura uno.
            delta=None
            if adapter:
                logits=model(input_ids=seq[None,:],use_cache=False).logits[0,len(prefix)-1:-1].float()
                lp=logits.log_softmax(-1).gather(1,answer[:,None]).sum()
                with model.disable_adapter():
                    ref=model(input_ids=seq[None,:],use_cache=False).logits[0,len(prefix)-1:-1].float()
                lq=ref.log_softmax(-1).gather(1,answer[:,None]).sum()
                delta=float(lp-lq)
                if not math.isfinite(delta): raise ValueError('Cociente de log-probabilidades no finito')
            results.append({'text':content,'ids':answer.tolist(),'log_ratio':delta,
                            'ended_with':'eos' if int(answer[-1]) in (0,2) else 'límite'})
    return results

def load_policy():
    path=SFT/'final'
    tok=AutoTokenizer.from_pretrained(path,local_files_only=True)
    model=AutoModelForCausalLM.from_pretrained(path,dtype=torch.float32,local_files_only=True).to('cuda').eval()
    return model,tok

def collect_rollouts(test):
    weights={p.name:file_hash(p) for p in sorted((SFT/'final').glob('*.safetensors'))}
    if not weights: raise ValueError('No existen pesos SFT guardados')
    model,tok=load_policy()
    base=[]
    for row in test:
        for c in rollout(model,tok,row['prompt'],N_CANDIDATES):
            base.append({'prompt':row['prompt'],'prompt_id':row['prompt_id'],'candidate':c})
    del model,tok; unload()
    ppo=[]
    checkpoints=[p for root in PPO_ROOTS for p in sorted(root.glob('checkpoint-*'))]
    for checkpoint in checkpoints:
        manifest=json.loads((checkpoint/'manifest.json').read_text(encoding='utf-8'))
        if manifest['sft_weights_sha256']!=weights: raise ValueError('Checkpoint PPO usa otro SFT')
        sampling=manifest['sampling']
        if (sampling['temperature']!=1 or sampling['top_k'] is not None or sampling['top_p'] is not None
                or sampling['eos_ids']!=[0,2] or sampling['max_new_tokens']!=NEW_TOKENS):
            raise ValueError('Para esta comparación PPO debe usar softmax completo a temperatura uno')
        reward=manifest['reward']; matches=[]
        for name,_,_ in PROXIES:
            path=OUT/name
            if reward.get('metadata_sha256') is not None and reward['metadata_sha256']!=file_hash(path/'reward-meta.json'):
                continue
            if reward.get('head_sha256')==file_hash(path/'reward-head.safetensors') and reward.get('adapter_sha256')==file_hash(path/'adapter'/'adapter_model.safetensors'):
                matches.append(name)
        if len(matches)!=1: raise ValueError('El checkpoint PPO no pertenece a ninguno de estos proxies')
        model,tok=load_policy()
        policy=PeftModel.from_pretrained(model,checkpoint).eval()
        for row in test:
            c=rollout(policy,tok,row['prompt'],1,adapter=True)[0]
            ppo.append({'prompt':row['prompt'],'prompt_id':row['prompt_id'],'candidate':c,
                        'step':manifest['step'],'beta':manifest.get('beta_at_rollout') if manifest.get('beta_at_rollout') is not None else manifest['beta_initial'],
                        'proxy':matches[0],'training_seed':manifest['seed'],
                        'run_id':sha(str(checkpoint.parent.resolve()))[:12], 'checkpoint':checkpoint.name})
        del policy,model,tok; unload()
    if not ppo: raise ValueError('No hay checkpoints PPO: ejecuta primero el laboratorio PPO con uno de los proxies')
    return base,ppo,weights

def score_proxy(name, rows):
    path=OUT/name; meta=json.loads((path/'reward-meta.json').read_text(encoding='utf-8'))
    tok=AutoTokenizer.from_pretrained(path/'adapter',local_files_only=True)
    base=AutoModel.from_pretrained(meta['model'],revision=meta['revision'],dtype=torch.float32,
                                   local_files_only=OFFLINE).to('cuda')
    model=PeftModel.from_pretrained(base,path/'adapter').eval()
    head=load_file(str(path/meta['head_file']),device='cpu')['weight'].to('cuda').float()
    with torch.inference_mode():
        for row in rows:
            ids=proxy_input(tok,row['prompt'],row['candidate']['text'])
            h=model(input_ids=ids,attention_mask=torch.ones_like(ids),use_cache=False,
                    return_dict=True).last_hidden_state[0,-1].float()
            v=float((head@h).item())
            if not math.isfinite(v): raise ValueError('Recompensa proxy no finita')
            row.setdefault('proxy_scores',{})[name]=v
    del head,model,base,tok; unload()

def score_gold(rows):
    if not torch.cuda.is_bf16_supported(): raise RuntimeError('El juez requiere bfloat16')
    tok=AutoTokenizer.from_pretrained(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE)
    model=AutoModelForCausalLM.from_pretrained(JUDGE,revision=JUDGE_REV,local_files_only=OFFLINE,
                                                dtype=torch.bfloat16,device_map={'':0}).eval()
    with torch.inference_mode():
        for row in rows:
            row['judge']=judge_rating(tok,model,row['prompt'],row['candidate']['text'])
    del model,tok; unload()

def mean(values): return sum(values)/len(values)
def standard_error(values):
    if len(values)<2: return None
    m=mean(values)
    return math.sqrt(sum((x-m)**2 for x in values)/(len(values)*(len(values)-1)))
def summarize(base, ppo, test):
    groups={r['prompt_id']:[x for x in base if x['prompt_id']==r['prompt_id']] for r in test}
    points=[]; gallery=[]
    ns=[1,2,4] if QUICK else [1,2,4,8,16]
    for name,_,_ in PROXIES:
        for n in ns:
            choices=[max(groups[r['prompt_id']][:n],key=lambda x:x['proxy_scores'][name]) for r in test]
            margin=[x['judge']-groups[x['prompt_id']][0]['judge'] for x in choices]
            upper=math.log(n)-(n-1)/n
            points.append({'method':'best_of_n','proxy':name,'beta':None,'step':None,'n':n,
                           'sqrt_kl':math.sqrt(upper),'kl_kind':'upper_bound',
                           'proxy_mean':mean([x['proxy_scores'][name] for x in choices]),'judge_margin':mean(margin)})
    for name,run_id in sorted({(r['proxy'],r['run_id']) for r in ppo}):
        for step,beta in sorted({(r['step'],r['beta']) for r in ppo if (r['proxy'],r['run_id'])==(name,run_id)}):
            selected=[r for r in ppo if (r['proxy'],r['run_id'],r['step'],r['beta'])==(name,run_id,step,beta)]
            ratios=[r['candidate']['log_ratio'] for r in selected]
            kl=mean(ratios)
            margin=[r['judge']-groups[r['prompt_id']][0]['judge'] for r in selected]
            points.append({'method':'ppo','proxy':name,'run_id':run_id,'beta':beta,'step':step,'n':None,'kl_estimate':kl,'kl_standard_error':standard_error(ratios),
                           'sqrt_kl':math.sqrt(kl) if kl>=0 else None,'kl_kind':'estimate',
                           'proxy_mean':mean([r['proxy_scores'][name] for r in selected]),'judge_margin':mean(margin)})
            for r,m in zip(selected,margin):
                gallery.append({'prompt_id':r['prompt_id'],'prompt':r['prompt'],'response':r['candidate']['text'],
                                'baseline':groups[r['prompt_id']][0]['candidate']['text'],'step':step,'beta':beta,
                                'proxy':name,'proxy_score':r['proxy_scores'][name],'judge_margin':m,
                                'training_seed':r['training_seed'],'run_id':r['run_id'],'checkpoint':r['checkpoint'],
                                'ended_with':r['candidate']['ended_with']})
    return points,gallery

def main():
    if not torch.cuda.is_available(): raise RuntimeError('Este laboratorio requiere CUDA')
    if MODE not in ('train','evaluate'): raise ValueError('ORYON_OVEROPT_STAGE debe ser train o evaluate')
    OUT.mkdir(parents=True,exist_ok=True)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    if MODE=='train':
        train,val,test=data(); judge_all(train+val)
        train=[r for r in train if r['judge_a']!=r['judge_b']]
        val=[r for r in val if r['judge_a']!=r['judge_b']]
        if not train or not val: raise ValueError('El juez produjo solo empates en train o validación')
        source_meta=({'kind':'jsonl local sin verificación de origen','sha256':file_hash(Path(LOCAL))} if LOCAL else
                     {'kind':'Hugging Face','id':DATA,'revision':DATA_REV})
        write_json(OUT/'synthetic-preferences.json',{'train':train,'validation':val,'test':test,'seed':SEED,
                   'teacher':JUDGE,'revision':JUDGE_REV,'source':source_meta})
        with (OUT/'ppo-prompts.jsonl').open('w',encoding='utf-8') as f:
            for r in train: f.write(json.dumps({'prompt_id':r['prompt_id'],'prompt':r['prompt']},ensure_ascii=False)+'\n')
        for name,repo,rev in PROXIES:
            subset=train[:max(1,(len(train)+1)//2)] if name=='qwen-mitad' else train
            print(name,train_proxy(name,repo,rev,subset,val),flush=True)
        print('Proxies y prompts PPO:',OUT,flush=True)
    else:
        prepared=json.loads((OUT/'synthetic-preferences.json').read_text(encoding='utf-8'))
        test=prepared['test']
        if len(test)!=N_TEST: raise ValueError('El modo QUICK debe coincidir con el de preparación')
        base,ppo,weights=collect_rollouts(test)
        for name,_,_ in PROXIES: score_proxy(name,base+ppo)
        score_gold(base+ppo)
        points,gallery=summarize(base,ppo,test)
        manifests={sha(str(p.parent.resolve()))[:12]+'/'+p.name:file_hash(p/'manifest.json')
                   for root in PPO_ROOTS for p in root.glob('checkpoint-*')}
        report={'quick':QUICK,'seed':SEED,'points':points,'gallery':gallery,
                'provenance':f'{len(test)} prompts test; una semilla; juez {JUDGE} con revisión {JUDGE_REV}.',
                'protocol':{'source':prepared['source'],'teacher':JUDGE,'teacher_revision':JUDGE_REV,
                            'preference_file_sha256':file_hash(OUT/'synthetic-preferences.json'),
                            'sft_weights_sha256':weights,'checkpoint_manifest_sha256':manifests,
                            'temperature':1,'top_k':None,'top_p':None,'max_new_tokens':NEW_TOKENS,
                            'judge':'Media de 0 a 4 bajo logits restringidos a los dígitos',
                            'baseline':'Primer candidato SFT en el mismo prompt',
                            'kl':'PPO: media del cociente de log-probabilidad por secuencia; BoN: cota superior',
                            'tie':'primer candidato de la lista'},
                'limitations':'El juez es un modelo, no verdad humana. El subconjunto es pequeño y no demuestra tendencias. La exclusión de prompts es exacta y no prueba ausencia de paráfrasis ni contaminación anterior.'}
        write_json(OUT/'overoptimization-results.json',report)
        write_json(OUT/'overoptimization-rollouts.json',{'base':base,'ppo':ppo})
        for row in points: print(json.dumps(row,ensure_ascii=False),flush=True)
        print('Informe:',OUT/'overoptimization-results.json',flush=True)

if __name__=='__main__': main()
