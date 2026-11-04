"""PPO de tokens con base SFT congelada, LoRA y recompensa verificable."""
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
from huggingface_hub import snapshot_download
from peft import LoraConfig, PeftModel, get_peft_model
from safetensors.torch import load_file, save_file
from transformers import AutoModel, AutoModelForCausalLM, AutoModelForSequenceClassification, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
SFT = Path(os.getenv('ORYON_SFT_DIR', './oryon-sft'))
OUT = Path(os.getenv('ORYON_PPO_DIR', './oryon-ppo'))
REWARD_DIR = os.getenv('ORYON_REWARD_DIR', '')
PROMPTS = os.getenv('ORYON_PPO_PROMPTS', '')
SENTIMENT = 'distilbert/distilbert-base-uncased-finetuned-sst-2-english'
SENTIMENT_REV = '714eb0fa89d2f80546fda750413ed43d93601a13'
SEED = 1919
TAU = 1.0
BETA = float(os.getenv('ORYON_PPO_BETA', '.1'))
GAMMA, LAMBDA, CLIP = 1., .95, .2
MAX_NEW = 8 if QUICK else 48
ROLLOUTS = 2 if QUICK else 8
UPDATES = 1 if QUICK else 80
EPOCHS = 2 if QUICK else 4
NO_EOS_PENALTY = .2
EOS = (0, 2)
ADAPT_KL = os.getenv('ORYON_PPO_ADAPT_KL') == '1'
KL_TARGET = float(os.getenv('ORYON_PPO_KL_TARGET', '1.0'))
KL_HORIZON = int(os.getenv('ORYON_PPO_KL_HORIZON', '100'))
if not math.isfinite(BETA) or BETA < 0: raise ValueError('ORYON_PPO_BETA debe ser finito y no negativo')
if not math.isfinite(KL_TARGET) or KL_TARGET <= 0 or KL_HORIZON <= 0: raise ValueError('Objetivo y horizonte KL deben ser positivos')
torch.set_num_threads(1)

def file_hash(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1024*1024), b''): h.update(block)
    return h.hexdigest()

def hashes(directory):
    return {p.name:file_hash(p) for p in sorted(Path(directory).glob('*.safetensors'))}

def gae(rewards, values, mask, gamma=1., lam=.95):
    r, v, m = np.asarray(rewards, float), np.asarray(values, float), np.asarray(mask, bool)
    if r.shape != v.shape or r.shape != m.shape or r.ndim != 2: raise ValueError('Formas incompatibles')
    if np.any(m[:,1:] & ~m[:,:-1]): raise ValueError('La máscara debe ser contigua y rellenar por la derecha')
    out = np.zeros_like(r); carry = np.zeros(r.shape[0])
    for t in reversed(range(r.shape[1])):
        next_mask = m[:,t+1] if t+1 < r.shape[1] else np.zeros(r.shape[0], bool)
        next_value = v[:,t+1] if t+1 < r.shape[1] else np.zeros(r.shape[0])
        delta = r[:,t] + gamma * next_value * next_mask - v[:,t]
        carry = (delta + gamma * lam * carry * next_mask) * m[:,t]
        out[:,t] = carry
    return out, (out + v) * m

def plain_ids(tok, text):
    if any(t and t in text for t in tok.all_special_tokens): raise ValueError('Token especial en el prompt')
    ids = tok.encode(text, add_special_tokens=False)
    if set(ids) & set(tok.all_special_ids): raise ValueError('Token de control en texto ordinario')
    if tok.decode(ids, skip_special_tokens=False, clean_up_tokenization_spaces=False) != text:
        raise ValueError('El prompt no recupera su texto exactamente')
    return ids

def prompt_ids(tok, text):
    # Misma plantilla explícita del SFT de l15, sin usar su código ni ficheros temporales.
    start, end = tok.convert_tokens_to_ids('<|im_start|>'), tok.convert_tokens_to_ids('<|im_end|>')
    if (start,end) != (1,2): raise ValueError('Se esperaba la plantilla SmolLM2 de l15')
    return ([start] + plain_ids(tok, 'user\n') + plain_ids(tok, text) + [end]
            + plain_ids(tok, '\n') + [start] + plain_ids(tok, 'assistant\n'))

def prompts():
    if PROMPTS:
        with open(PROMPTS, encoding='utf-8') as f: rows = [json.loads(line) for line in f if line.strip()]
        if not rows or any(not isinstance(r.get('prompt'),str) or not r['prompt'] for r in rows):
            raise ValueError('El JSONL debe contener prompts no vacíos')
        return [{'prompt':r['prompt'], 'prompt_id':r.get('prompt_id') or hashlib.sha256(r['prompt'].encode()).hexdigest()} for r in rows]
    return [{'prompt_id':str(i), 'prompt':p} for i,p in enumerate([
        'Write a short positive review of a fictional film.',
        'Describe an uplifting fictional movie in a few sentences.',
        'Write a warm review of a fictional comedy.',
        'Describe a fictional film with a hopeful ending.'])]

def stats(model, head, prefix, actions, reference=False):
    ids = torch.tensor([prefix + actions], dtype=torch.long, device='cuda')
    manager = model.disable_adapter() if reference else None
    if manager is not None: manager.__enter__()
    try:
        result = model(input_ids=ids, use_cache=False, output_hidden_states=True, return_dict=True)
        start = len(prefix)-1; end = start + len(actions)
        logits = result.logits[0,start:end].float() / TAU
        logp = torch.log_softmax(logits, dim=-1)
        selected = logp.gather(1, torch.tensor(actions, device='cuda')[:,None]).squeeze(1)
        entropy = -(logp.exp()*logp).sum(dim=-1)
        value = head(result.hidden_states[-1][0,start:end].float()).squeeze(-1)
        return selected, value, entropy
    finally:
        if manager is not None: manager.__exit__(None, None, None)

def reference_probe(model, prefix, actions):
    # Compara toda la distribución en la misma secuencia, no solo el token muestreado.
    with torch.no_grad(), model.disable_adapter():
        ids = torch.tensor([prefix + actions], dtype=torch.long, device='cuda')
        logits = model(input_ids=ids, use_cache=False, return_dict=True).logits[0]
        start = len(prefix)-1
        return torch.log_softmax(logits[start:start+len(actions)].float()/TAU, dim=-1).cpu()

def rollout(model, head, tok, item, generator):
    prefix = prompt_ids(tok, item['prompt']); actions = []; log_old = []; old_value = []; old_entropy = []
    if len(prefix) + MAX_NEW > model.config.max_position_embeddings:
        raise ValueError('El prompt y el horizonte exceden el contexto de la política')
    model.eval(); head.eval()
    with torch.no_grad():
        for _ in range(MAX_NEW):
            out = model(input_ids=torch.tensor([prefix+actions], device='cuda'), use_cache=False,
                        output_hidden_states=True, return_dict=True)
            logp = torch.log_softmax(out.logits[0,-1].float()/TAU, dim=-1)
            token = int(torch.multinomial(logp.exp(), 1, generator=generator).item())
            actions.append(token); log_old.append(float(logp[token])); old_value.append(float(head(out.hidden_states[-1][0,-1].float())))
            old_entropy.append(float(-(logp.exp()*logp).sum()))
            if token in EOS: break
        verify, _, _ = stats(model,head,prefix,actions)
        old = torch.tensor(log_old, device='cuda')
        if not torch.allclose(verify, old, atol=2e-4, rtol=2e-4):
            raise RuntimeError('Las log-probs del muestreo y la evaluación no coinciden')
        ref, _, _ = stats(model,head,prefix,actions,reference=True)
        if not torch.isfinite(old).all() or not torch.isfinite(ref).all():
            raise ValueError('Log-probabilidades no finitas en el rollout')
    return {'prompt_id':item['prompt_id'], 'prompt':item['prompt'], 'prefix':prefix, 'actions':actions,
            'text':tok.decode(actions, skip_special_tokens=True), 'old_logp':log_old,
            'ref_logp':ref.tolist(), 'old_values':old_value, 'old_entropy':old_entropy,
            'ended_eos':actions[-1] in EOS, 'truncated':actions[-1] not in EOS}

class SentimentReward:
    def __init__(self):
        self.tok = AutoTokenizer.from_pretrained(SENTIMENT, revision=SENTIMENT_REV, local_files_only=OFFLINE)
        self.model = AutoModelForSequenceClassification.from_pretrained(SENTIMENT, revision=SENTIMENT_REV,
                     local_files_only=OFFLINE, dtype=torch.float32).to('cuda').eval()
        labels = {str(v).upper():int(k) for k,v in self.model.config.id2label.items()}
        if 'POSITIVE' not in labels: raise ValueError('No se ha identificado la clase positiva')
        self.positive = labels['POSITIVE']
        snapshot = snapshot_download(SENTIMENT, revision=SENTIMENT_REV, local_files_only=OFFLINE,
                                     allow_patterns=['*.safetensors'])
        weights = hashes(snapshot)
        if not weights: raise ValueError('No se encontraron pesos safetensors del clasificador')
        self.metadata = {'kind':'clasificador sentimiento', 'model':SENTIMENT, 'revision':SENTIMENT_REV,
                         'weights_sha256':weights, 'score':'probabilidad clase positiva',
                         'input':'continuación decodificada; máximo 512 tokens del clasificador'}
    def __call__(self, row):
        full_ids = self.tok(row['text'], truncation=False)['input_ids']
        row['classifier_tokens_before_truncation'] = len(full_ids)
        row['classifier_truncated'] = len(full_ids) > 512
        batch = self.tok(row['text'], return_tensors='pt', truncation=True, max_length=512).to('cuda')
        with torch.no_grad(): return float(self.model(**batch).logits.softmax(-1)[0,self.positive])

class PairReward:
    def __init__(self, directory):
        directory = Path(directory)
        meta = json.loads((directory/'reward-meta.json').read_text(encoding='utf-8'))
        self.tok = AutoTokenizer.from_pretrained(directory/meta['adapter'], local_files_only=True)
        base = AutoModel.from_pretrained(meta['model'], revision=meta['revision'], local_files_only=OFFLINE,
                                         dtype=torch.float32, attn_implementation='sdpa').to('cuda')
        snapshot = snapshot_download(meta['model'], revision=meta['revision'], local_files_only=OFFLINE,
                                     allow_patterns=['*.safetensors'])
        if hashes(snapshot) != meta['weights_sha256']:
            raise ValueError('Las huellas de la base reward no coinciden')
        self.model = PeftModel.from_pretrained(base, directory/meta['adapter'], is_trainable=False).eval()
        self.head = torch.nn.Linear(meta['hidden_size'],1,bias=False,device='cuda')
        self.head.load_state_dict(load_file(str(directory/meta['head_file']), device='cpu')); self.head.eval()
        self.max_context = meta['max_context']
        if file_hash(directory/meta['head_file']) != meta['head_sha256']:
            raise ValueError('La huella de la cabeza reward no coincide')
        if file_hash(directory/meta['adapter']/'adapter_model.safetensors') != meta['adapter_sha256']:
            raise ValueError('La huella del adaptador reward no coincide')
        self.metadata = {'kind':'reward model l18', 'model':meta['model'], 'revision':meta['revision'],
                         'head_sha256':meta['head_sha256'], 'adapter_sha256':meta['adapter_sha256'],
                         'metadata_sha256':file_hash(directory/'reward-meta.json'),
                         'base_weights_sha256':meta['weights_sha256']}
    def __call__(self, row):
        if any(t and t in row['prompt']+row['text'] for t in self.tok.all_special_tokens):
            raise ValueError('El contenido incluye una grafía de token especial del reward model')
        messages = [{'role':'user','content':row['prompt']},{'role':'assistant','content':row['text']}]
        ids = self.tok.apply_chat_template(messages, tokenize=True, add_generation_prompt=False)
        if isinstance(ids, Mapping): ids = ids['input_ids']
        if not ids or len(ids)>self.max_context: raise ValueError('Respuesta fuera de contexto del reward model')
        t = torch.tensor([ids],device='cuda')
        with torch.no_grad():
            hidden = self.model(input_ids=t, attention_mask=torch.ones_like(t), use_cache=False,
                                return_dict=True).last_hidden_state[0,-1]
            return float(self.head(hidden.float()).squeeze())

def checkpoint(model, head, step, manifest):
    path = OUT/f'checkpoint-{step}'
    model.save_pretrained(path, safe_serialization=True)
    save_file({'weight':head.weight.detach().cpu().contiguous(), 'bias':head.bias.detach().cpu().contiguous()},
              str(path/'value-head.safetensors'))
    data = {**manifest, 'step':step, 'adapter_sha256':file_hash(path/'adapter_model.safetensors'),
            'value_head_sha256':file_hash(path/'value-head.safetensors')}
    (path/'manifest.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')

def main():
    if not torch.cuda.is_available(): raise RuntimeError('Este laboratorio requiere CUDA')
    meta_path = SFT/'sft-report.json'; base_dir = SFT/'final'
    if not meta_path.is_file() or not base_dir.is_dir(): raise FileNotFoundError('Ejecuta y guarda el SFT de l15 primero')
    sft_report = json.loads(meta_path.read_text(encoding='utf-8'))
    if not sft_report.get('checkpoint_saved'): raise ValueError('El SFT no guardó checkpoint')
    if sft_report.get('model') != 'HuggingFaceTB/SmolLM2-135M': raise ValueError('Se esperaba el SFT SmolLM2 de l15')
    base_hashes = hashes(base_dir)
    if not base_hashes: raise ValueError('No hay pesos safetensors en el checkpoint SFT')
    OUT.mkdir(parents=True, exist_ok=True)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    tok = AutoTokenizer.from_pretrained(base_dir, local_files_only=True)
    base = AutoModelForCausalLM.from_pretrained(base_dir, local_files_only=True, dtype=torch.float32,
                                                 attn_implementation='sdpa').to('cuda')
    base.config.use_cache = False
    config = LoraConfig(r=8, lora_alpha=16, lora_dropout=0., bias='none', task_type='CAUSAL_LM',
                        target_modules=['q_proj','v_proj'])
    model = get_peft_model(base,config).eval()
    named_trainable = [(name,p) for name,p in model.named_parameters() if p.requires_grad]
    if not named_trainable or any('lora_' not in name for name,_ in named_trainable):
        raise RuntimeError('La política tiene pesos entrenables fuera de LoRA')
    trainable = [p for _,p in named_trainable]
    head = torch.nn.Linear(model.config.hidden_size,1,device='cuda',dtype=torch.float32)
    optimizer = torch.optim.AdamW([{'params':trainable,'lr':1e-5},{'params':head.parameters(),'lr':1e-4}])
    reward = PairReward(REWARD_DIR) if REWARD_DIR else SentimentReward()
    cases = prompts(); generator = torch.Generator(device='cuda').manual_seed(SEED)
    beta = BETA; logs = []
    manifest = {'seed':SEED, 'sft_dir':str(SFT), 'sft_report_sha256':file_hash(meta_path),
                'sft_weights_sha256':base_hashes, 'reference':'base SFT exacta con adaptador PPO desactivado',
                'reward':reward.metadata, 'template':'SmolLM2 SFT l15, user y prefijo assistant',
                'sampling':{'temperature':TAU, 'top_k':None, 'top_p':None, 'eos_ids':list(EOS),
                            'max_new_tokens':MAX_NEW, 'no_eos_penalty':NO_EOS_PENALTY,
                            'truncation':'horizonte finito terminal, sin bootstrap'},
                'beta_initial':BETA, 'adaptive_kl':ADAPT_KL, 'kl_target_per_sequence':KL_TARGET,
                'kl_horizon_sequences':KL_HORIZON, 'gamma':GAMMA, 'lambda':LAMBDA, 'clip':CLIP}
    checkpoint(model,head,0,manifest)
    fixed_probe = None; reference_before = None
    for step in range(UPDATES):
        rows = [rollout(model,head,tok,cases[(step*ROLLOUTS+i)%len(cases)],generator) for i in range(ROLLOUTS)]
        if step == 0 and any(not np.allclose(r['old_logp'],r['ref_logp'],atol=2e-4,rtol=2e-4) for r in rows):
            raise RuntimeError('El adaptador inicial no reproduce la referencia SFT')
        if fixed_probe is None:
            fixed_probe = (rows[0]['prefix'], rows[0]['actions'])
            reference_before = reference_probe(model, *fixed_probe)
        for row in rows:
            row['terminal_reward'] = reward(row)
            if not math.isfinite(row['terminal_reward']): raise ValueError('Recompensa terminal no finita')
            kl = np.asarray(row['old_logp'])-np.asarray(row['ref_logp'])
            per_token = -beta*kl; per_token[-1] += row['terminal_reward'] - (NO_EOS_PENALTY if row['truncated'] else 0.)
            values = np.asarray(row['old_values'])
            advantages, returns = gae(per_token[None,:],values[None,:],np.ones((1,len(values)),bool),GAMMA,LAMBDA)
            row.update({'token_rewards':per_token.tolist(), 'advantages':advantages[0].tolist(),
                        'returns':returns[0].tolist(), 'sampled_kl':float(kl.sum())})
        flat = np.concatenate([np.asarray(r['advantages']) for r in rows])
        mean, std = float(flat.mean()), float(flat.std())
        for row in rows:
            row['normalized_advantages'] = ((np.asarray(row['advantages'])-mean)/(std+1e-8)).tolist() if len(flat)>1 and std>1e-8 else row['advantages']
        for _ in range(EPOCHS):
            optimizer.zero_grad(set_to_none=True); total = sum(len(r['actions']) for r in rows)
            for row in rows:
                lp, value, entropy = stats(model,head,row['prefix'],row['actions'])
                old = torch.tensor(row['old_logp'],device='cuda'); adv = torch.tensor(row['normalized_advantages'],device='cuda')
                target = torch.tensor(row['returns'],device='cuda'); ratio = torch.exp(lp-old)
                if not torch.isfinite(ratio).all() or not torch.isfinite(value).all():
                    raise ValueError('Razones PPO o valores no finitos')
                policy = -torch.minimum(ratio*adv, ratio.clamp(1-CLIP,1+CLIP)*adv).sum()/total
                value_loss = .5*(value-target).square().sum()/total
                (policy + .5*value_loss).backward()
            torch.nn.utils.clip_grad_norm_(trainable+list(head.parameters()),1.)
            optimizer.step()
        reference_after = reference_probe(model, *fixed_probe)
        reference_change = float((reference_after-reference_before).abs().max())
        if not torch.allclose(reference_after,reference_before,atol=2e-5,rtol=2e-5):
            raise RuntimeError('La distribución de la referencia SFT cambió tras la actualización')
        kl_mean = sum(r['sampled_kl'] for r in rows)/len(rows)
        logs.append({'step':step+1,'beta':beta,'mean_sampled_sequence_kl':kl_mean,
                     'mean_terminal_reward':sum(r['terminal_reward'] for r in rows)/len(rows),
                     'mean_length':sum(len(r['actions']) for r in rows)/len(rows),
                     'mean_entropy_per_token':sum(sum(r['old_entropy']) for r in rows)/sum(len(r['actions']) for r in rows),
                     'reference_max_logprob_change':reference_change,
                     'rollouts':rows})
        checkpoint(model,head,step+1,{**manifest,'beta_at_rollout':beta})
        if ADAPT_KL:
            error = max(-.2,min(.2,kl_mean/KL_TARGET-1.))
            beta *= 1 + error * min(1.,len(rows)/KL_HORIZON)
        logs[-1]['beta_next'] = beta
        (OUT/'ppo-report.json').write_text(json.dumps({'manifest':manifest,'updates':logs},ensure_ascii=False,indent=2),encoding='utf-8')
        print('Paso:',step+1,'recompensa:',logs[-1]['mean_terminal_reward'],'KL muestral:',kl_mean,flush=True)
    del reward, model, head, optimizer; gc.collect(); torch.cuda.empty_cache()

if __name__ == '__main__': main()
