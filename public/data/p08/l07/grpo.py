"""Prototipo GRPO p08-l07. Requiere el checkpoint SFT regenerado y CUDA.

Una época de GSM8K por defecto, G=4. P08_GSM_TRAIN_LIMIT permite una prueba
corta explícita y nunca se presenta como la campaña completa.
"""
import hashlib
import importlib.metadata
import importlib.util
import json
import os
import uuid
from pathlib import Path

import numpy as np
import torch
from datasets import load_dataset
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REV = '7ae557604adf67be50417f59c2c2f167def9a775'
DATA_REV = '740312add88f781978c0658806c59bc2815b9866'
ADAPTER = Path(os.environ['P08_L04_DIR']) / 'adaptadores/r64-att-0.0002'
spec = importlib.util.spec_from_file_location('verifier', Path(__file__).with_name('gsm_verifier.py'))
verifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verifier)
GROUP = int(os.environ.get('P08_GRPO_GROUP', '4'))
BETA = float(os.environ.get('P08_GRPO_BETA', '0.02'))
MAX_NEW, CLIP, SEED = 128, 0.2, 0
if GROUP < 2 or not np.isfinite(BETA) or BETA < 0:
    raise ValueError('El grupo debe tener al menos dos muestras y beta debe ser finito y no negativo')
torch.manual_seed(SEED)
np.random.seed(SEED)
tok = AutoTokenizer.from_pretrained(MODEL, revision=REV, local_files_only=True)
tok.padding_side = 'left'
dataset = load_dataset('openai/gsm8k', 'main', revision=DATA_REV)
limit = int(os.environ.get('P08_GSM_TRAIN_LIMIT', len(dataset['train'])))
if not 1 <= limit <= len(dataset['train']):
    raise ValueError('El límite de entrenamiento debe estar entre 1 y el tamaño del train')
OUT = Path(os.environ.get('P08_GRPO_DIR', 'p08-grpo')) / f'g{GROUP}-beta{BETA:g}' / ('completo' if limit == len(dataset['train']) else f'corto-{limit}')
OUT.mkdir(parents=True, exist_ok=True)

def load(trainable, adapter=ADAPTER):
    base = AutoModelForCausalLM.from_pretrained(MODEL, revision=REV, dtype=torch.bfloat16,
                                                 device_map='cuda', local_files_only=True)
    return PeftModel.from_pretrained(base, adapter, is_trainable=trainable).eval()

def prompt(row):
    content = (row['question'] + '\nSolve the problem. End with exactly one numeric final answer in '
               '<respuesta>number</respuesta> and write nothing after the closing tag.')
    return tok.apply_chat_template([{'role': 'user', 'content': content}], tokenize=False,
                                   add_generation_prompt=True)

@torch.no_grad()
def sample(model, row, n, stochastic):
    x = tok(prompt(row), return_tensors='pt', add_special_tokens=False).to('cuda')
    kwargs = {'max_new_tokens': MAX_NEW, 'pad_token_id': tok.pad_token_id,
              'do_sample': stochastic, 'num_return_sequences': n}
    if stochastic:
        # La distribución de muestreo debe ser la misma que la usada en las razones de política.
        # Qwen fija por defecto temperatura, top-k, top-p y penalización de repetición no triviales.
        kwargs.update(temperature=1.0, top_p=1.0, top_k=0, repetition_penalty=1.0)
    sequences = model.generate(**x, **kwargs)
    start = x['input_ids'].shape[1]
    completion = sequences[:, start:]
    mask = torch.ones_like(completion)
    eos_ids = model.generation_config.eos_token_id
    eos_ids = eos_ids if isinstance(eos_ids, list) else [eos_ids]
    ended = []
    for i, seq in enumerate(completion):
        eos = torch.isin(seq, torch.tensor(eos_ids, device=seq.device)).nonzero()
        ended.append(bool(len(eos)))
        if len(eos):
            mask[i, int(eos[0]) + 1:] = 0
    texts = tok.batch_decode(completion, skip_special_tokens=True)
    gold = verifier.gsm_gold(row['answer'])
    records = [{**verifier.verify(text, gold), 'terminated_eos': end,
                'truncated': not end and completion.shape[1] >= MAX_NEW} for text, end in zip(texts, ended)]
    return sequences, mask, start, texts, records

def token_stats(model, sequences, mask, start):
    prefix_mask = torch.ones((sequences.shape[0], start), dtype=torch.long, device='cuda')
    attention = torch.cat([prefix_mask, mask], dim=1)
    positions = torch.arange(start - 1, sequences.shape[1] - 1, device='cuda')
    logits = model(input_ids=sequences, attention_mask=attention, logits_to_keep=positions, use_cache=False).logits.float()
    log_distribution = logits.log_softmax(-1)
    logp = log_distribution.gather(-1, sequences[:, start:].unsqueeze(-1)).squeeze(-1)
    with torch.no_grad():
        detached = log_distribution.detach()
        entropy = -(detached.exp() * detached).sum(-1)
    return logp, entropy

@torch.no_grad()
def evaluate(model, name):
    path = OUT / f'{name}.json'
    partial = OUT / f'{name}.jsonl'
    results = [json.loads(line) for line in partial.read_text(encoding='utf-8').splitlines()] if partial.exists() else []
    if len(results) > 500 or any(r['id'] != i for i, r in enumerate(results)):
        raise ValueError('Evaluación parcial desordenada o demasiado larga')
    for i in range(len(results), 500):
        row = dataset['test'][i]
        _, _, _, text, records = sample(model, row, 1, False)
        record = {'id': i, 'text': text[0], **records[0]}
        with partial.open('a', encoding='utf-8') as file:
            file.write(json.dumps(record, ensure_ascii=False) + '\n')
            file.flush(); os.fsync(file.fileno())
        results.append(record)
        if i % 50 == 0: print(name, i, '/ 500', flush=True)
    path.write_text(json.dumps(results, ensure_ascii=False), encoding='utf-8')
    return results

def finish(policy, before):
    after_path = OUT / 'after.json'
    after = json.loads(after_path.read_text(encoding='utf-8')) if after_path.exists() else evaluate(policy, 'after')
    if len(before) != 500 or len(after) != 500 or any(a['id'] != b['id'] for a, b in zip(before, after)):
        raise ValueError('Las evaluaciones no contienen las mismas 500 preguntas')
    difference = np.array([b['correct'] - a['correct'] for a, b in zip(before, after)])
    rng = np.random.default_rng(SEED)
    bootstrap = difference[rng.integers(0, len(difference), (10000, len(difference)))].mean(1)
    report = {'n_test': 500, 'n_train': limit, 'group': GROUP, 'initial': float(np.mean([x['correct'] for x in before])),
              'final': float(np.mean([x['correct'] for x in after])), 'delta': float(difference.mean()),
              'ci_95': np.percentile(bootstrap, [2.5, 97.5]).tolist(), 'seed': SEED,
              'scope': 'completo' if limit == len(dataset['train']) else 'corto'}
    (OUT / 'results.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False), flush=True)

def train():
    manifest = {'model': MODEL, 'revision': REV, 'data_revision': DATA_REV, 'n_train': limit,
        'test_indices': list(range(500)), 'seed': SEED, 'group': GROUP, 'max_new_tokens': MAX_NEW,
        'beta': BETA, 'clip': CLIP, 'learning_rate': 1e-6,
        'updates_per_group': 2,
        'sampling': {'temperature': 1.0, 'top_p': 1.0, 'top_k': 0, 'repetition_penalty': 1.0},
        'sft_sha256': hashlib.sha256((ADAPTER / 'adapter_model.safetensors').read_bytes()).hexdigest(),
        'template_sha256': hashlib.sha256(str(tok.chat_template).encode('utf-8')).hexdigest(),
        'script_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'tokenizer_sha256': hashlib.sha256(json.dumps(tok.get_vocab(), sort_keys=True).encode('utf-8')).hexdigest(),
        'torch': torch.__version__, 'transformers': importlib.metadata.version('transformers'),
        'peft': importlib.metadata.version('peft'), 'gpu': torch.cuda.get_device_name()}
    manifest_path = OUT / 'manifest.json'
    if manifest_path.exists() and json.loads(manifest_path.read_text(encoding='utf-8')) != manifest:
        raise ValueError('El manifiesto no coincide con la ejecución existente')
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    final_path = OUT / 'final-adapter'
    if final_path.exists():
        before_path = OUT / 'before.json'
        if not before_path.exists(): raise RuntimeError('Falta evaluación inicial para el adaptador final')
        policy = load(False, final_path)
        finish(policy, json.loads(before_path.read_text(encoding='utf-8')))
        return
    checkpoints = sorted((p for p in OUT.glob('checkpoint-*') if (p / 'state.pt').exists()),
                         key=lambda p: int(p.name.split('-')[-1]))
    checkpoint = checkpoints[-1] if checkpoints else None
    policy = load(True, checkpoint or ADAPTER)
    # Dos adaptadores sobre una sola base congelada: referencia SFT y política entrenable.
    policy.load_adapter(ADAPTER, adapter_name='reference', is_trainable=False)
    policy.set_adapter('default')
    before_path = OUT / 'before.json'
    before = json.loads(before_path.read_text(encoding='utf-8')) if before_path.exists() else evaluate(policy, 'before')
    params = [p for p in policy.parameters() if p.requires_grad]
    optimizer = torch.optim.AdamW(params, lr=1e-6, weight_decay=0)
    order = np.random.default_rng(SEED).permutation(len(dataset['train']))[:limit]
    start = 0
    history = []
    if checkpoint:
        state = torch.load(checkpoint / 'state.pt', map_location='cpu', weights_only=True)
        start = int(state['step']); optimizer.load_state_dict(state['optimizer'])
        torch.set_rng_state(state['cpu_rng']); torch.cuda.set_rng_state(state['cuda_rng'])
        history = state['history']
        if len(history) != start: raise RuntimeError('El historial no cubre el checkpoint')
    for step, idx in enumerate(order[start:], start + 1):
        row = dataset['train'][int(idx)]
        sequences, mask, start, texts, records = sample(policy, row, GROUP, True)
        rewards = torch.tensor([r['correct'] + 0.1 * r['format'] for r in records], device='cuda')
        adv = (rewards - rewards.mean()) / (rewards.std(unbiased=False) + 1e-8)
        with torch.no_grad():
            old, _ = token_stats(policy, sequences, mask, start)
            policy.set_adapter('reference', inference_mode=True)
            ref_logp, _ = token_stats(policy, sequences, mask, start)
            policy.set_adapter('default')
        for _ in range(2):
            logp, entropy = token_stats(policy, sequences, mask, start)
            valid = mask.bool()
            ratio = torch.exp(torch.where(valid, logp - old, 0.))
            clipped = ratio.clamp(1 - CLIP, 1 + CLIP)
            delta = torch.where(valid, ref_logp - logp, 0.)
            kl = torch.expm1(delta) - delta
            loss = ((-torch.minimum(ratio * adv[:, None], clipped * adv[:, None]) + BETA * kl) * mask).sum() / mask.sum()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(params, 1)
            optimizer.step(); optimizer.zero_grad(set_to_none=True)
        entry = {'step': step, 'reward': float(rewards.mean()), 'kl_est': float((kl.detach() * mask).sum() / mask.sum()),
                 'entropy': float((entropy.detach() * mask).sum() / mask.sum()), 'length': float(mask.sum(1).float().mean()),
                 'clip_fraction': float(((((ratio.detach() < 1-CLIP) & (adv[:, None] < 0)) |
                                          ((ratio.detach() > 1+CLIP) & (adv[:, None] > 0))) * mask).sum() / mask.sum()),
                 'zero_variance': bool(rewards.std(unbiased=False) == 0), 'correct': [r['correct'] for r in records],
                 'format': [r['format'] for r in records],
                 'truncated_fraction': float(np.mean([r['truncated'] for r in records])),
                 'sample': texts[0]}
        history.append(entry)
        if step % 50 == 0 or step == limit:
            print('paso', step, '/', limit, 'recompensa', entry['reward'], 'KL', entry['kl_est'], flush=True)
            (OUT / 'history.json').write_text(json.dumps(history, ensure_ascii=False), encoding='utf-8')
            checkpoint_dir = OUT / f'checkpoint-{step}'
            if checkpoint_dir.exists(): raise FileExistsError(checkpoint_dir)
            staging = OUT / f'inprogress-{uuid.uuid4().hex}'
            policy.save_pretrained(staging, selected_adapters=['default'])
            with (staging / 'state.pt').open('wb') as file:
                torch.save({'step': step, 'optimizer': optimizer.state_dict(), 'cpu_rng': torch.get_rng_state(),
                            'cuda_rng': torch.cuda.get_rng_state(), 'history': history}, file)
                file.flush(); os.fsync(file.fileno())
            staging.rename(checkpoint_dir)
    staging = OUT / f'final-inprogress-{uuid.uuid4().hex}'
    policy.save_pretrained(staging, selected_adapters=['default'])
    staging.rename(OUT / 'final-adapter')
    (OUT / 'history.json').write_text(json.dumps(history, ensure_ascii=False), encoding='utf-8')
    finish(policy, before)

if __name__ == '__main__':
    if not ADAPTER.is_dir(): raise RuntimeError('Primero regenera el adaptador SFT')
    train()
