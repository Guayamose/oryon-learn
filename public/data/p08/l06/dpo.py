"""Barrido de DPO y diagnósticos para p08-l06."""
import hashlib
import json
import os
import re
import uuid
from pathlib import Path
import gc

import numpy as np
import torch
import torch.nn.functional as F
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REV = '7ae557604adf67be50417f59c2c2f167def9a775'
ROOT = Path(os.environ['P08_L04_DIR'])
ADAPTER = ROOT / 'adaptadores/r64-att-0.0002'
SAMPLES = Path(os.environ.get('P08_PREFERENCES_DIR', 'p08-preferencias')) / 'samples_train.json'
OUT = Path(os.environ.get('P08_DPO_DIR', 'p08-dpo'))
OUT.mkdir(parents=True, exist_ok=True)
SEED, BETAS = 0, [0.05, 0.1, 0.5]
tok = AutoTokenizer.from_pretrained(MODEL, revision=REV, local_files_only=True)
tok.padding_side = 'left'

def load(trainable, adapter=ADAPTER):
    base = AutoModelForCausalLM.from_pretrained(MODEL, revision=REV, dtype=torch.bfloat16,
                                                 device_map='cuda', local_files_only=True)
    return PeftModel.from_pretrained(base, adapter, is_trainable=trainable).eval()

def encode(prompt, answer):
    prefix = tok.apply_chat_template([{'role': 'user', 'content': prompt}], tokenize=False,
                                     add_generation_prompt=True)
    p = tok(prefix, add_special_tokens=False)['input_ids']
    ids = tok(prefix + answer + '<|im_end|>', add_special_tokens=False)['input_ids']
    if ids[:len(p)] != p or len(ids) <= len(p):
        raise ValueError('La tokenización o plantilla no conserva el prefijo')
    return ids, len(p)

def score(model, prompt, answer):
    ids, boundary = encode(prompt, answer)
    inp = torch.tensor([ids], device='cuda')
    pos = torch.arange(boundary - 1, len(ids) - 1, device='cuda')
    logits = model(input_ids=inp, logits_to_keep=pos, use_cache=False).logits.float()
    target = inp[:, boundary:]
    return logits.log_softmax(-1).gather(-1, target.unsqueeze(-1)).sum()

def load_pairs(validation=False):
    rows = json.loads(SAMPLES.read_text(encoding='utf-8'))
    pairs = []
    for row in rows:
        bucket = int(hashlib.sha256(('p08-rm|' + row['group']).encode()).hexdigest(), 16) % 5
        if (bucket == 0) != validation:
            continue
        good = [a for a, c in zip(row['answers'], row['correct']) if c]
        bad = [a for a, c in zip(row['answers'], row['correct']) if not c]
        if good and bad:
            for k in range(min(4, len(good) * len(bad))):
                pairs.append({'id': row['id'], 'group': row['group'], 'prompt': row['prompt'], 'chosen': good[k % len(good)],
                              'rejected': bad[(k // len(good)) % len(bad)]})
    return pairs

def cache_reference(pairs, label):
    fingerprint = hashlib.sha256(SAMPLES.read_bytes()).hexdigest()
    weights = ADAPTER / 'adapter_model.safetensors'
    adapter_hash = hashlib.sha256(weights.read_bytes()).hexdigest()
    config_hash = hashlib.sha256((ADAPTER / 'adapter_config.json').read_bytes()).hexdigest()
    source_hash = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    tokens = [(encode(row['prompt'], row['chosen']), encode(row['prompt'], row['rejected'])) for row in pairs]
    token_hash = hashlib.sha256(json.dumps(tokens, separators=(',', ':')).encode('utf-8')).hexdigest()
    cache = OUT / f'reference-{label}.json'
    if cache.exists():
        old = json.loads(cache.read_text(encoding='utf-8'))
        if (old['samples_sha256'], old['adapter_sha256'], old['config_sha256'], old['tokens_sha256'],
            old['revision'], old['script_sha256']) != (fingerprint, adapter_hash, config_hash, token_hash, REV, source_hash):
            raise ValueError('La referencia o los pares cambiaron: caché inválida')
        return old['rows']
    partial = OUT / f'reference-{label}.jsonl'
    manifest = OUT / f'reference-{label}.manifest.json'
    metadata = {'samples_sha256': fingerprint, 'adapter_sha256': adapter_hash, 'config_sha256': config_hash,
                'tokens_sha256': token_hash, 'script_sha256': source_hash, 'modelo': MODEL, 'revision': REV}
    if manifest.exists() and json.loads(manifest.read_text(encoding='utf-8')) != metadata:
        raise ValueError('La referencia o los pares cambiaron: parcial inválido')
    if partial.exists() and not manifest.exists(): raise ValueError('El parcial no tiene manifiesto')
    manifest.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding='utf-8')
    rows = [json.loads(line) for line in partial.read_text(encoding='utf-8').splitlines()] if partial.exists() else []
    if len(rows) > len(pairs) or any({k: r[k] for k in pair} != pair for r, pair in zip(rows, pairs)):
        raise ValueError('El parcial no corresponde a los pares actuales')
    ref = load(False)
    with torch.no_grad():
        with partial.open('a', encoding='utf-8') as file:
            for i in range(len(rows), len(pairs)):
                row = pairs[i]
                entry = {**row, 'ref_chosen': float(score(ref, row['prompt'], row['chosen'])),
                         'ref_rejected': float(score(ref, row['prompt'], row['rejected']))}
                rows.append(entry)
                file.write(json.dumps(entry, ensure_ascii=False) + '\n')
                if i % 25 == 0: file.flush(); os.fsync(file.fileno())
                if i % 100 == 0: print('referencia', i, '/', len(pairs), flush=True)
    cache.write_text(json.dumps({'samples_sha256': fingerprint, 'adapter_sha256': adapter_hash,
        'config_sha256': config_hash, 'tokens_sha256': token_hash,
        'script_sha256': source_hash,
        'modelo': MODEL, 'revision': REV, 'rows': rows}, ensure_ascii=False), encoding='utf-8')
    del ref; gc.collect(); torch.cuda.empty_cache()
    return rows

@torch.no_grad()
def classify(model, rows):
    result = []
    for start in range(0, len(rows), 16):
        chunk = rows[start:start + 16]
        texts = [tok.apply_chat_template([{'role': 'user', 'content': r['prompt']}], tokenize=False,
                 add_generation_prompt=True) for r in chunk]
        inputs = tok(texts, return_tensors='pt', padding=True, add_special_tokens=False).to('cuda')
        output = model.generate(**inputs, max_new_tokens=12, do_sample=False, pad_token_id=tok.pad_token_id)
        answers = tok.batch_decode(output[:, inputs['input_ids'].shape[1]:], skip_special_tokens=True)
        for row, text in zip(chunk, answers):
            # Mismo extractor de p08-l04; el etiquetado estricto de pares es otro protocolo.
            match = re.search(r'CWE-(\d+)', text)
            result.append({'id': row['id'], 'group': row['group'], 'answer': text, 'length': len(tok.encode(text, add_special_tokens=False)),
                'correct': int(bool(match) and int(match.group(1)) in row['gold'])})
    return result

def paired(a, b):
    if len(a) != len(b) or any((x['id'], x['group']) != (y['id'], y['group']) for x, y in zip(a, b)):
        raise ValueError('Las evaluaciones no están alineadas por aviso y componente')
    d = np.array([y['correct'] - x['correct'] for x, y in zip(a, b)], dtype=float)
    groups = sorted({x['group'] for x in a})
    members = [np.array([i for i, x in enumerate(a) if x['group'] == group]) for group in groups]
    sums = np.array([d[idx].sum() for idx in members])
    counts = np.array([len(idx) for idx in members])
    rng = np.random.default_rng(SEED)
    sampled = rng.integers(0, len(groups), (10000, len(groups)))
    boot = sums[sampled].sum(axis=1) / counts[sampled].sum(axis=1)
    return {'difference': float(d.mean()), 'ci': np.percentile(boot, [2.5, 97.5]).tolist(),
        'win_with_ties_half': float(np.mean((d > 0) + 0.5 * (d == 0))), 'bootstrap_groups': len(groups)}

@torch.no_grad()
def diagnostics(model, rows, beta, step):
    entries = []
    for row in rows:
        chosen = float(score(model, row['prompt'], row['chosen']))
        rejected = float(score(model, row['prompt'], row['rejected']))
        margin = beta * ((chosen - row['ref_chosen']) - (rejected - row['ref_rejected']))
        c_ids, c_start = encode(row['prompt'], row['chosen'])
        r_ids, r_start = encode(row['prompt'], row['rejected'])
        entries.append((chosen, rejected, margin, len(c_ids) - c_start, len(r_ids) - r_start))
    means = np.mean(entries, axis=0)
    return {'step': step, 'chosen': float(means[0]), 'rejected': float(means[1]), 'margin': float(means[2]),
            'chosen_tokens': float(means[3]), 'rejected_tokens': float(means[4]), 'pairs': len(entries)}

def train(beta, rows, validation, dev, baseline):
    torch.manual_seed(SEED)
    prefix = f'beta-{beta:g}'
    run_manifest = {'beta': beta, 'seed': SEED, 'source_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'reference_train_sha256': hashlib.sha256((OUT / 'reference-train.json').read_bytes()).hexdigest(),
        'reference_validation_sha256': hashlib.sha256((OUT / 'reference-validation.json').read_bytes()).hexdigest(),
        'adapter_sha256': hashlib.sha256((ADAPTER / 'adapter_model.safetensors').read_bytes()).hexdigest(),
        'learning_rate': 1e-6, 'weight_decay': 0, 'batch_pairs': 4, 'epochs': 1}
    run_path = OUT / f'{prefix}-manifest.json'
    if run_path.exists() and json.loads(run_path.read_text(encoding='utf-8')) != run_manifest:
        raise ValueError('Cambió la configuración o el conjunto del barrido')
    run_path.write_text(json.dumps(run_manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    checkpoints = sorted((p for p in OUT.glob(f'{prefix}-checkpoint-*') if (p / 'state.pt').is_file()),
                         key=lambda p: int(p.name.split('-')[-1]))
    checkpoint = checkpoints[-1] if checkpoints else None
    model = load(True, checkpoint / 'adapter' if checkpoint else ADAPTER)
    params = [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.AdamW(params, lr=1e-6, weight_decay=0)
    order = np.random.default_rng(SEED).permutation(len(rows))
    history = []
    training_loss = []
    first_step = 0
    if checkpoint:
        state = torch.load(checkpoint / 'state.pt', map_location='cpu', weights_only=True)
        first_step = int(state['step']); opt.load_state_dict(state['optimizer'])
        torch.set_rng_state(state['cpu_rng']); torch.cuda.set_rng_state(state['cuda_rng'])
        history = state['history']; training_loss = state['training_loss']
        if len(training_loss) != first_step: raise ValueError('El historial DPO no coincide con el checkpoint')
    else:
        history = [diagnostics(model, validation, beta, 0)]
    for start in range(first_step * 4, len(order), 4):
        chunk = [rows[i] for i in order[start:start+4]]
        step_loss = 0.
        for row in chunk:
            chosen = score(model, row['prompt'], row['chosen'])
            rejected = score(model, row['prompt'], row['rejected'])
            margin = beta * ((chosen - row['ref_chosen']) - (rejected - row['ref_rejected']))
            (F.softplus(-margin) / len(chunk)).backward()
            step_loss += float(F.softplus(-margin).detach()) / len(chunk)
        torch.nn.utils.clip_grad_norm_(params, 1)
        opt.step(); opt.zero_grad(set_to_none=True)
        training_loss.append(step_loss)
        step = start // 4 + 1
        if step % 50 == 0 or start + len(chunk) == len(order):
            history.append(diagnostics(model, validation, beta, step))
            final_checkpoint = OUT / f'{prefix}-checkpoint-{step}'
            if final_checkpoint.exists(): raise FileExistsError(final_checkpoint)
            staging = OUT / f'dpo-inprogress-{uuid.uuid4().hex}'
            staging.mkdir(); model.save_pretrained(staging / 'adapter')
            with (staging / 'state.pt').open('wb') as file:
                torch.save({'step': step, 'optimizer': opt.state_dict(), 'cpu_rng': torch.get_rng_state(),
                            'cuda_rng': torch.cuda.get_rng_state(), 'history': history,
                            'training_loss': training_loss}, file)
                file.flush(); os.fsync(file.fileno())
            staging.rename(final_checkpoint)
        if start % 100 == 0: print('beta', beta, 'pares', start, '/', len(order), flush=True)
    path = OUT / f'beta-{beta:g}'
    if path.exists():
        checkpoint_path = OUT / f'{prefix}-checkpoint-{len(training_loss)}' / 'adapter/adapter_model.safetensors'
        if not checkpoint_path.is_file() or hashlib.sha256((path / 'adapter_model.safetensors').read_bytes()).digest() != hashlib.sha256(checkpoint_path.read_bytes()).digest():
            raise ValueError('El adaptador final existente no coincide con el checkpoint')
    else:
        staging = OUT / f'dpo-final-inprogress-{uuid.uuid4().hex}'
        model.save_pretrained(staging); staging.rename(path)
    evaluated = classify(model, dev)
    provenance = {'model': MODEL, 'revision': REV,
        'base_sha256': 'fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe',
        'adapter_sha256': hashlib.sha256((ADAPTER / 'adapter_model.safetensors').read_bytes()).hexdigest(),
        'train_cache_sha256': hashlib.sha256((OUT / 'reference-train.json').read_bytes()).hexdigest(),
        'validation_cache_sha256': hashlib.sha256((OUT / 'reference-validation.json').read_bytes()).hexdigest(),
        'baseline_sha256': hashlib.sha256((OUT / 'sft-dev.json').read_bytes()).hexdigest(),
        'baseline_file': 'sft-dev.json',
        'script_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'device': torch.cuda.get_device_name(), 'torch': torch.__version__}
    record = {'beta': beta, 'seed': SEED, 'pairs': len(rows), 'provenance': provenance,
              'dev': evaluated, 'vs_sft': paired(baseline, evaluated),
              'history': history, 'training_loss': training_loss,
              'history_scope': 'pares de validación fijos, excluidos del ajuste',
              'scope': 'una época; desarrollo, no prueba final'}
    (OUT / f'beta-{beta:g}.json').write_text(json.dumps(record, ensure_ascii=False), encoding='utf-8')
    del model, opt; gc.collect(); torch.cuda.empty_cache()
    return record

if __name__ == '__main__':
    if not ADAPTER.is_dir() or not SAMPLES.is_file():
        raise RuntimeError('Faltan adaptador SFT y muestras on-policy de l05')
    train_pairs, validation_pairs = load_pairs(), load_pairs(validation=True)
    if not train_pairs or not validation_pairs: raise RuntimeError('No hay pares contrastivos en ambas particiones')
    rows = cache_reference(train_pairs, 'train')
    validation = cache_reference(validation_pairs, 'validation')
    dev = json.loads((ROOT / 'dev.json').read_text(encoding='utf-8'))
    components = json.loads((ROOT / 'componentes.json').read_text(encoding='utf-8'))
    for row in dev:
        key = ' '.join(re.findall(r'\w+', row['text'].casefold()))
        row['group'] = components[key]
    baseline_path = OUT / 'sft-dev.json'
    baseline_manifest = OUT / 'sft-dev.manifest.json'
    contract = {'model': MODEL, 'revision': REV,
        'script_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'adapter_sha256': hashlib.sha256((ADAPTER / 'adapter_model.safetensors').read_bytes()).hexdigest(),
        'dev_sha256': hashlib.sha256((ROOT / 'dev.json').read_bytes()).hexdigest(),
        'components_sha256': hashlib.sha256((ROOT / 'componentes.json').read_bytes()).hexdigest(),
        'evaluation': 'eval, greedy, batch16, extractor l04', 'torch': torch.__version__}
    if baseline_path.exists() or baseline_manifest.exists():
        if not baseline_path.exists() or not baseline_manifest.exists():
            raise ValueError('La línea base está incompleta; conserva y revisa los archivos')
        recorded = json.loads(baseline_manifest.read_text(encoding='utf-8'))
        if recorded['contract'] != contract or recorded['baseline_sha256'] != hashlib.sha256(baseline_path.read_bytes()).hexdigest():
            raise ValueError('La línea base guardada no coincide con el protocolo')
        baseline = json.loads(baseline_path.read_text(encoding='utf-8'))
    else:
        model = load(False)
        baseline = classify(model, dev)
        del model; gc.collect(); torch.cuda.empty_cache()
        temporary = baseline_path.with_suffix('.json.tmp')
        with temporary.open('w', encoding='utf-8') as file:
            json.dump(baseline, file, ensure_ascii=False); file.flush(); os.fsync(file.fileno())
        os.replace(temporary, baseline_path)
        baseline_manifest.write_text(json.dumps({'contract': contract,
            'baseline_sha256': hashlib.sha256(baseline_path.read_bytes()).hexdigest()},
            ensure_ascii=False, indent=2), encoding='utf-8')
    print('SFT desarrollo', np.mean([r['correct'] for r in baseline]), flush=True)
    for beta in BETAS:
        saved = OUT / f'beta-{beta:g}.json'
        if saved.exists():
            r = json.loads(saved.read_text(encoding='utf-8'))
            if (r['provenance']['script_sha256'] != hashlib.sha256(Path(__file__).read_bytes()).hexdigest() or
                r['provenance']['baseline_sha256'] != hashlib.sha256(baseline_path.read_bytes()).hexdigest()):
                raise ValueError('El resultado DPO procede de otro código')
        else:
            r = train(beta, rows, validation, dev, baseline)
        print('beta', beta, 'vs SFT:', r['vs_sft'], flush=True)
