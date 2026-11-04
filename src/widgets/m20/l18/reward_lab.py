"""Reward model por pares con cabeza escalar, LoRA y evaluación agrupada."""
import gc
import hashlib
import json
import math
import os
import random
from collections import defaultdict
from collections.abc import Mapping
from pathlib import Path

import numpy as np
import torch
from datasets import load_dataset
from huggingface_hub import snapshot_download
from peft import LoraConfig, get_peft_model
from safetensors.torch import save_file
from torch.nn import functional as F
from transformers import AutoModel, AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
OUT = Path(os.getenv('ORYON_REWARD_DIR', './oryon-reward'))
DATA_LOCAL = os.getenv('ORYON_REWARD_JSONL', '')
MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
MODEL_REV = '7ae557604adf67be50417f59c2c2f167def9a775'
JUDGE = 'Qwen/Qwen2.5-3B-Instruct'
JUDGE_REV = 'aa8e72537993ba99e69dfaafa59ed015b17504d1'
DATA = 'HuggingFaceH4/ultrafeedback_binarized'
DATA_REV = '3949bf5f8c17c394422ccfab0c31ea9c20bdeb85'
SEED = 1818
MAX_CONTEXT = 384
TRAIN_COUNT, VAL_COUNT, TEST_COUNT = (8, 4, 8) if QUICK else (512, 64, 128)
STEPS = 2 if QUICK else 256
torch.set_num_threads(1)

def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()
def normal(text): return ' '.join(text.split()).casefold()

def file_hash(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for part in iter(lambda: f.read(1024 * 1024), b''): h.update(part)
    return h.hexdigest()

def snapshot_hashes(repo, revision):
    snapshot = Path(snapshot_download(repo, revision=revision, local_files_only=OFFLINE,
                                     allow_patterns=['*.safetensors','config.json','tokenizer.json']))
    weights = {path.name: file_hash(path) for path in sorted(snapshot.glob('*.safetensors'))}
    if not weights: raise ValueError('No se encontraron pesos safetensors para calcular sus huellas')
    return weights

def source(split):
    if DATA_LOCAL:
        def read():
            with open(DATA_LOCAL, encoding='utf-8') as f:
                for line in f:
                    row = json.loads(line)
                    if row.get('split') == split: yield row
        return read()
    if OFFLINE: raise ValueError('Fija ORYON_REWARD_JSONL para usar datos sin red')
    return iter(load_dataset(DATA, split=split, revision=DATA_REV, streaming=True))

def parse(row):
    chosen, rejected = row.get('chosen'), row.get('rejected')
    if not isinstance(chosen, list) or not isinstance(rejected, list) or len(chosen) != 2 or len(rejected) != 2:
        raise ValueError('Se requieren dos turnos por respuesta')
    if not all(isinstance(m, dict) for m in chosen + rejected): raise ValueError('Turno no válido')
    if [m.get('role') for m in chosen] != ['user','assistant'] or [m.get('role') for m in rejected] != ['user','assistant']:
        raise ValueError('Roles inesperados')
    q, w, l = chosen[0].get('content'), chosen[1].get('content'), rejected[1].get('content')
    if not all(isinstance(x, str) and x.strip() for x in (q,w,l)) or q != rejected[0].get('content'):
        raise ValueError('El prompt debe coincidir en ambas respuestas')
    if len(q) > 400 or len(w) > 600 or len(l) > 600: raise ValueError('Longitud filtrada')
    sw, sl = row.get('score_chosen'), row.get('score_rejected')
    if not isinstance(sw, (int,float)) or not isinstance(sl, (int,float)) or not sw > sl:
        raise ValueError('Empate, puntuación ausente o etiqueta incoherente')
    return {'prompt': q, 'chosen': w, 'rejected': l, 'prompt_hash': sha(normal(q)),
            'chosen_hash': sha(w), 'rejected_hash': sha(l),
            'source_chosen_score': float(sw), 'source_rejected_score': float(sl)}

def token_ids(tokenizer, prompt, answer):
    if any(t and t in prompt + answer for t in tokenizer.all_special_tokens):
        raise ValueError('El contenido incluye una grafía de token especial')
    ids = tokenizer.apply_chat_template([{'role':'user','content':prompt}, {'role':'assistant','content':answer}],
                                        tokenize=True, add_generation_prompt=False)
    if isinstance(ids, Mapping): ids = ids['input_ids']
    if not ids or len(ids) > MAX_CONTEXT: raise ValueError('La pareja supera el contexto')
    return ids

def collect(tokenizer):
    test, seen_pairs, rejected = [], set(), defaultdict(int)
    for row in source('test_prefs'):
        try:
            item = parse(row)
            token_ids(tokenizer, item['prompt'], item['chosen']); token_ids(tokenizer, item['prompt'], item['rejected'])
        except ValueError as exc:
            rejected[str(exc)] += 1; continue
        pair = (item['prompt_hash'], item['chosen_hash'], item['rejected_hash'])
        if pair in seen_pairs: continue
        seen_pairs.add(pair); test.append(item)
        if len(test) == TEST_COUNT: break
    if len(test) != TEST_COUNT: raise ValueError('No hay suficientes pares test válidos')
    blocked = {p['prompt_hash'] for p in test}
    train, val, split_by_prompt = [], [], {}
    for row in source('train_prefs'):
        try:
            item = parse(row)
            token_ids(tokenizer, item['prompt'], item['chosen']); token_ids(tokenizer, item['prompt'], item['rejected'])
        except ValueError as exc:
            rejected[str(exc)] += 1; continue
        key = item['prompt_hash']
        if key in blocked: continue
        pair = (key, item['chosen_hash'], item['rejected_hash'])
        if pair in seen_pairs: continue
        seen_pairs.add(pair)
        group = 'val' if int(key[:8],16) % 10 == 0 else 'train'
        split_by_prompt[key] = group
        if group == 'val' and len(val) < VAL_COUNT: val.append(item)
        if group == 'train' and len(train) < TRAIN_COUNT: train.append(item)
        if len(train) == TRAIN_COUNT and len(val) == VAL_COUNT: break
    if len(train) != TRAIN_COUNT or len(val) != VAL_COUNT: raise ValueError('Faltan pares train o validación')
    assert not {p['prompt_hash'] for p in train} & {p['prompt_hash'] for p in val}
    assert not ({p['prompt_hash'] for p in train+val} & blocked)
    return train, val, test, dict(rejected)

def score(backbone, head, ids):
    inputs = torch.tensor([ids], dtype=torch.long, device='cuda')
    # Un ejemplo por llamada: no hay padding; el último token pertenece a la plantilla real.
    hidden = backbone(input_ids=inputs, attention_mask=torch.ones_like(inputs),
                      use_cache=False, return_dict=True).last_hidden_state[0, -1]
    return head(hidden.float()).squeeze(-1)

def pair_scores(backbone, head, tokenizer, pair):
    a = token_ids(tokenizer, pair['prompt'], pair['chosen'])
    b = token_ids(tokenizer, pair['prompt'], pair['rejected'])
    return (score(backbone, head, a), score(backbone, head, b),
            len(tokenizer.encode(pair['chosen'], add_special_tokens=False)),
            len(tokenizer.encode(pair['rejected'], add_special_tokens=False)))

def sigmoid(x):
    return 1 / (1 + math.exp(-max(-60., min(60., x))))

def metrics(rows):
    if not rows: raise ValueError('No hay pares para evaluar')
    groups = defaultdict(list)
    for x in rows: groups[x['prompt_hash']].append(1. if x['margin'] > 0 else .5 if x['margin'] == 0 else 0.)
    correct = [1. if x['margin'] > 0 else .5 if x['margin'] == 0 else 0. for x in rows]
    probs = [sigmoid(x['margin']) for x in rows]
    bins = []
    # Ambas orientaciones de cada par producen (p,1) y (1-p,0).
    for k in range(10):
        items = [(p,1) for p in probs] + [(1-p,0) for p in probs]
        subset = [(p,y) for p,y in items if min(int(p * 10), 9) == k]
        if subset:
            bins.append({'bin': k, 'n': len(subset), 'confidence': sum(p for p,_ in subset)/len(subset),
                         'frequency': sum(y for _,y in subset)/len(subset)})
    x = np.array([r['length_difference'] for r in rows], dtype=float)
    y = np.array([r['margin'] for r in rows], dtype=float)
    correlation = float(np.corrcoef(x,y)[0,1]) if len(rows) > 1 and x.std() > 0 and y.std() > 0 else None
    return {'pairs': len(rows), 'prompts': len(groups), 'pair_accuracy': sum(correct)/len(rows),
            'prompt_balanced_accuracy': sum(sum(v)/len(v) for v in groups.values())/len(groups),
            'pair_brier': sum((1-p)**2 for p in probs)/len(probs), 'bins_symmetric': bins,
            'ece_10_symmetric': sum(b['n'] * abs(b['confidence'] - b['frequency']) for b in bins)/(2*len(rows)),
            'pearson_margin_length_difference': correlation}

def evaluate(backbone, head, tokenizer, pairs):
    backbone.eval(); head.eval(); output = []
    with torch.no_grad():
        for p in pairs:
            rw, rl, nw, nl = pair_scores(backbone, head, tokenizer, p)
            output.append({**p, 'reward_chosen': float(rw), 'reward_rejected': float(rl),
                           'margin': float(rw-rl), 'length_chosen': nw, 'length_rejected': nl,
                           'length_difference': nw-nl})
    return output, metrics(output)

def judge_input(tokenizer, pair, swapped):
    first, second = (pair['rejected'], pair['chosen']) if swapped else (pair['chosen'], pair['rejected'])
    prompt = ('Choose the better answer to the user request. Reply with A or B only.\n'
              'User request: ' + pair['prompt'] + '\nAnswer A:\n' + first + '\nAnswer B:\n' + second)
    ids = tokenizer.apply_chat_template([{'role':'user','content':prompt}], tokenize=True, add_generation_prompt=True)
    if isinstance(ids, Mapping): ids = ids['input_ids']
    if len(ids) > 1024: raise ValueError('Par demasiado largo para el juez')
    return ids

def judge(rows):
    tok = AutoTokenizer.from_pretrained(JUDGE, revision=JUDGE_REV, local_files_only=OFFLINE)
    labels = [tok.encode(c, add_special_tokens=False) for c in ('A','B')]
    if any(len(x) != 1 for x in labels): raise ValueError('A y B deben ser tokens individuales')
    model = AutoModelForCausalLM.from_pretrained(JUDGE, revision=JUDGE_REV, local_files_only=OFFLINE,
                                                  dtype=torch.bfloat16, device_map={'':0}).eval()
    hashes = snapshot_hashes(JUDGE, JUDGE_REV)
    with torch.no_grad():
        for row in rows:
            scores = []
            try:
                for swap in (False, True):
                    ids = judge_input(tok, row, swap)
                    logits = model(input_ids=torch.tensor([ids], device='cuda'), use_cache=False).logits[0,-1]
                    scores.append(float(logits[labels[0][0]] - logits[labels[1][0]]))
                row['judge'] = {'ab_logit_difference': scores[0], 'ba_logit_difference': scores[1],
                                'chosen_vs_rejected': (scores[0]-scores[1])/2}
            except ValueError as exc:
                row['judge'] = {'unavailable': str(exc)}
    del model; gc.collect(); torch.cuda.empty_cache()
    return hashes

def main():
    if not torch.cuda.is_available(): raise RuntimeError('Este laboratorio requiere CUDA')
    OUT.mkdir(parents=True, exist_ok=True)
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=MODEL_REV, local_files_only=OFFLINE)
    train, val, test, rejected = collect(tokenizer)
    source_id = 'JSONL local, origen por verificar' if DATA_LOCAL else DATA
    source_revision = None if DATA_LOCAL else DATA_REV
    test_prompts = {p['prompt_hash']: p['prompt'] for p in test}
    with (OUT / 'test-prompts.jsonl').open('w', encoding='utf-8') as f:
        for key, prompt in test_prompts.items():
            f.write(json.dumps({'prompt_id':key, 'prompt':prompt, 'source':source_id,
                                'revision':source_revision, 'split':'test_prefs'}, ensure_ascii=False) + '\n')
    backbone = AutoModel.from_pretrained(MODEL, revision=MODEL_REV, local_files_only=OFFLINE,
                                        dtype=torch.float32, attn_implementation='sdpa').to('cuda')
    base_hashes = snapshot_hashes(MODEL, MODEL_REV)
    backbone.config.use_cache = False
    backbone.gradient_checkpointing_enable(gradient_checkpointing_kwargs={'use_reentrant':False})
    config = LoraConfig(r=8, lora_alpha=16, lora_dropout=.05, bias='none', task_type='FEATURE_EXTRACTION',
                        target_modules=['q_proj','k_proj','v_proj','o_proj'])
    backbone = get_peft_model(backbone, config)
    head = torch.nn.Linear(backbone.config.hidden_size, 1, bias=False, device='cuda', dtype=torch.float32)
    params = [p for p in backbone.parameters() if p.requires_grad] + list(head.parameters())
    opt = torch.optim.AdamW(params, lr=1e-4)
    history = []
    for step in range(STEPS):
        backbone.train(); head.train(); opt.zero_grad(set_to_none=True)
        pair = train[step % len(train)]
        rw, rl, _, _ = pair_scores(backbone, head, tokenizer, pair)
        loss = F.softplus(rl-rw); loss.backward()
        torch.nn.utils.clip_grad_norm_(params, 1.)
        opt.step(); history.append(float(loss.detach()))
    validation, validation_metrics = evaluate(backbone, head, tokenizer, val)
    results, test_metrics = evaluate(backbone, head, tokenizer, test)
    backbone.save_pretrained(OUT / 'adapter', safe_serialization=True)
    tokenizer.save_pretrained(OUT / 'adapter')
    save_file({'weight': head.weight.detach().cpu().contiguous()}, str(OUT / 'reward-head.safetensors'))
    metadata = {'model':MODEL, 'revision':MODEL_REV, 'weights_sha256':base_hashes, 'hidden_size':backbone.config.hidden_size,
                'head':'linear sin sesgo', 'dtype':'float32', 'pooling':'último token real, sin padding',
                'max_context':MAX_CONTEXT, 'template':'apply_chat_template user + assistant',
                'adapter':'adapter', 'head_file':'reward-head.safetensors',
                'adapter_sha256':file_hash(OUT / 'adapter' / 'adapter_model.safetensors'),
                'head_sha256':file_hash(OUT / 'reward-head.safetensors')}
    (OUT / 'reward-meta.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding='utf-8')
    del opt, head, backbone; gc.collect(); torch.cuda.empty_cache()
    data_source = {'id': source_id, 'revision': source_revision,
                   'annotation':'no verificada para la fuente local' if DATA_LOCAL else 'GPT-4, preferencias binarizadas',
                   'local_sha256': file_hash(DATA_LOCAL) if DATA_LOCAL else None}
    report = {'model':metadata, 'data':data_source, 'seed':SEED, 'quick':QUICK, 'steps':STEPS,
              'split_policy':'test_prefs; train_prefs se divide por hash del prompt y excluye prompts test.',
              'train_prompt_hashes':[r['prompt_hash'] for r in train],
              'validation_prompt_hashes':[r['prompt_hash'] for r in val],
              'test_prompt_hashes':[r['prompt_hash'] for r in test],
              'rejected':rejected, 'training_loss':history, 'validation_metrics':validation_metrics,
              'test_metrics':test_metrics, 'test':results,
              'judge':{'id':JUDGE, 'revision':JUDGE_REV, 'status':'pendiente',
                       'description':'Dos órdenes, media de diferencias de logits A/B. No es un árbitro infalible.'},
              'limitations':'Etiquetas GPT-4, sin techo de acuerdo humano; pocos pares, sin garantía de calibración ni causalidad por longitud.'}
    report_path = OUT / 'reward-report.json'
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    if os.getenv('ORYON_REWARD_SKIP_JUDGE') != '1':
        if not torch.cuda.is_bf16_supported(): raise RuntimeError('El juez requiere CUDA con bfloat16')
        judge_hashes = judge(results)
        available = [r for r in results if 'chosen_vs_rejected' in r.get('judge', {})]
        decisive = [r for r in available if r['margin'] != 0 and r['judge']['chosen_vs_rejected'] != 0]
        agreement = sum((r['margin'] > 0) == (r['judge']['chosen_vs_rejected'] > 0) for r in decisive)
        report['judge'].update({'status':'evaluado', 'weights_sha256':judge_hashes,
                                'pairs_available':len(available), 'pairs_decisive':len(decisive),
                                'agreement':agreement/len(decisive) if decisive else None})
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    else:
        report['judge']['status'] = 'omitido'
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Validación:', validation_metrics, 'test:', test_metrics, 'juez:', report['judge'], flush=True)

if __name__ == '__main__': main()
