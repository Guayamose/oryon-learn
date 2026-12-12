"""Preferencias on-policy y reward model para p08-l05."""
import hashlib
import json
import os
import re
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REVISION = '7ae557604adf67be50417f59c2c2f167def9a775'
ROOT = Path(os.environ['P08_L04_DIR'])
ADAPTER = ROOT / 'adaptadores/r64-att-0.0002'
OUT = Path(os.environ.get('P08_PREFERENCES_DIR', 'p08-preferencias'))
OUT.mkdir(parents=True, exist_ok=True)
DEVICE = 'cuda'
SEED, N = 0, 16
torch.manual_seed(SEED)
tok = AutoTokenizer.from_pretrained(MODEL, revision=REVISION, local_files_only=True)
tok.padding_side = 'left'

def model_sft(trainable=False):
    base = AutoModelForCausalLM.from_pretrained(MODEL, revision=REVISION, dtype=torch.bfloat16,
        device_map=DEVICE, local_files_only=True)
    return PeftModel.from_pretrained(base, ADAPTER, is_trainable=trainable)

def exact_answer(text, gold):
    match = re.fullmatch(r'CWE-(\d+)', text.strip(), re.IGNORECASE)
    return bool(match and int(match.group(1)) in gold)

def l04_domain_answer(text, gold):
    # Protocolo fijado en p08-l04, distinto de la regla estricta de etiquetado.
    match = re.search(r'CWE-(\d+)', text)
    return bool(match and int(match.group(1)) in gold)

def check_sft_gradient(model):
    row = json.loads((ROOT / 'train.json').read_text(encoding='utf-8'))[0]
    user = [{'role': 'user', 'content': row['prompt']}]
    prefix = tok.apply_chat_template(user, add_generation_prompt=True, tokenize=False)
    full = tok.apply_chat_template(user + [{'role': 'assistant', 'content': row['answer']}], tokenize=False)
    end = '<|im_end|>'
    if not full.startswith(prefix + row['answer'] + end):
        raise ValueError('La plantilla de diálogo ha cambiado')
    prefix_ids = tok(prefix, add_special_tokens=False)['input_ids']
    ids = tok(prefix + row['answer'] + end, add_special_tokens=False)['input_ids']
    if ids[:len(prefix_ids)] != prefix_ids:
        raise ValueError('La tokenización del prefijo cambia al añadir la respuesta')
    labels = [-100] * len(prefix_ids) + ids[len(prefix_ids):]
    positions = [i for i in range(len(ids) - 1) if labels[i + 1] != -100]
    assert positions and labels[-1] == tok.convert_tokens_to_ids('<|im_end|>')
    with torch.enable_grad():
        output = model(input_ids=torch.tensor([ids], device=DEVICE),
                       logits_to_keep=torch.tensor(positions, device=DEVICE))
        targets = torch.tensor([labels[i + 1] for i in positions], device=DEVICE)
        loss = F.cross_entropy(output.logits[0].float(), targets)
        loss.backward()
    grads = [p.grad.float().norm().item() for name, p in model.named_parameters()
             if 'lora_B' in name and p.grad is not None]
    assert grads and max(grads) > 0
    evidence = {'supervised_tokens': len(positions), 'loss': float(loss.detach()), 'max_lora_b_gradient': max(grads),
                'adapter_sha256': hashlib.sha256((ADAPTER / 'adapter_model.safetensors').read_bytes()).hexdigest()}
    model.zero_grad(set_to_none=True)
    for parameter in model.parameters(): parameter.requires_grad_(False)
    (OUT / 'sft-gradient.json').write_text(json.dumps(evidence, indent=2), encoding='utf-8')
    print('Gradiente SFT:', evidence, flush=True)

def examples():
    train = json.loads((ROOT / 'train.json').read_text(encoding='utf-8'))
    dev = json.loads((ROOT / 'dev.json').read_text(encoding='utf-8'))
    labels = json.loads((ROOT / 'multi-gold.json').read_text(encoding='utf-8'))
    components = json.loads((ROOT / 'componentes.json').read_text(encoding='utf-8'))
    norm = lambda text: ' '.join(re.findall(r'\w+', text.casefold()))
    train = [{'id': r['id'], 'group': components[norm(r['evidence'])], 'prompt': r['prompt'], 'gold': labels[norm(r['evidence'])]}
             for r in train if r['kind'] == 'clasificar']
    dev = [{**r, 'group': components[norm(r['text'])]} for r in dev]
    return train, dev

def sampling_manifest(rows):
    return {'model': MODEL, 'revision': REVISION, 'adapter_sha256': hashlib.sha256(
        (ADAPTER / 'adapter_model.safetensors').read_bytes()).hexdigest(),
        'adapter_config_sha256': hashlib.sha256((ADAPTER / 'adapter_config.json').read_bytes()).hexdigest(),
        'rows_sha256': hashlib.sha256(json.dumps(rows, ensure_ascii=False, sort_keys=True).encode('utf-8')).hexdigest(),
        'script_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
        'n': N, 'temperature': 0.8, 'top_p': 0.95, 'top_k': 0, 'repetition_penalty': 1.0,
        'max_new_tokens': 12, 'seed': SEED, 'batch': 4}

def verified_samples(rows, path, manifest):
    """Rechaza cachés sin procedencia o que no coinciden con sus registros parciales."""
    partial, manifest_path = path.with_suffix('.jsonl'), path.with_suffix('.manifest.json')
    if (path.exists() or partial.exists()) and not manifest_path.is_file():
        raise ValueError('Hay muestras sin manifiesto; consérvalas y usa otro directorio')
    if manifest_path.exists() and json.loads(manifest_path.read_text(encoding='utf-8')) != manifest:
        raise ValueError('El manifiesto de generación no coincide con el protocolo actual')
    result = [json.loads(line) for line in partial.read_text(encoding='utf-8').splitlines()] if partial.exists() else []
    if len(result) > len(rows) or (len(result) % 4 and len(result) != len(rows)):
        raise ValueError('Archivo parcial con un lote incompleto: revísalo antes de reanudar')
    for old, row in zip(result, rows):
        if any(old.get(key) != row.get(key) for key in ('id', 'prompt', 'group', 'gold')):
            raise ValueError('Las filas del parcial no corresponden a los datos actuales')
        answers, correct = old.get('answers'), old.get('correct')
        if (not isinstance(answers, list) or len(answers) != N or
                not all(isinstance(answer, str) for answer in answers) or
                correct != [int(exact_answer(answer, row['gold'])) for answer in answers]):
            raise ValueError('Muestras o etiquetas del parcial incompletas o inconsistentes')
    if path.exists():
        if not partial.is_file() or len(result) != len(rows):
            raise ValueError('El resultado final no tiene un parcial completo verificable')
        if json.loads(path.read_text(encoding='utf-8')) != result:
            raise ValueError('El resultado final no coincide con el parcial')
        gradient_path = OUT / 'sft-gradient.json'
        if (not gradient_path.is_file() or
                json.loads(gradient_path.read_text(encoding='utf-8')).get('adapter_sha256') != manifest['adapter_sha256']):
            raise ValueError('Falta una comprobación de gradiente del adaptador correspondiente')
        return result, True
    return result, False

@torch.no_grad()
def generate(rows, path, manifest, result):
    partial, manifest_path = path.with_suffix('.jsonl'), path.with_suffix('.manifest.json')
    if not manifest_path.exists():
        with manifest_path.open('x', encoding='utf-8') as file:
            json.dump(manifest, file, ensure_ascii=False, indent=2)
    model = model_sft(trainable=True).eval()
    gradient_path = OUT / 'sft-gradient.json'
    if not gradient_path.exists():
        check_sft_gradient(model)
    else:
        saved_gradient = json.loads(gradient_path.read_text(encoding='utf-8'))
        if saved_gradient.get('adapter_sha256') is None:
            check_sft_gradient(model)
        elif saved_gradient['adapter_sha256'] != manifest['adapter_sha256']:
            raise ValueError('El gradiente registrado corresponde a otro adaptador')
    for parameter in model.parameters(): parameter.requires_grad_(False)
    for start in range(len(result), len(rows), 4):
        torch.manual_seed(SEED + start)
        batch = rows[start:start + 4]
        text = [tok.apply_chat_template([{'role': 'user', 'content': r['prompt']}], tokenize=False,
              add_generation_prompt=True) for r in batch]
        inputs = tok(text, return_tensors='pt', padding=True, add_special_tokens=False).to(DEVICE)
        out = model.generate(**inputs, do_sample=True, temperature=0.8, top_p=0.95,
            top_k=0, repetition_penalty=1.0, max_new_tokens=12, num_return_sequences=N, pad_token_id=tok.pad_token_id)
        decoded = tok.batch_decode(out[:, inputs['input_ids'].shape[1]:], skip_special_tokens=True)
        fresh = []
        for i, row in enumerate(batch):
            answers = decoded[i*N:(i+1)*N]
            fresh.append({**row, 'answers': answers, 'correct': [int(exact_answer(a, row['gold'])) for a in answers]})
        with partial.open('a', encoding='utf-8') as file:
            for row in fresh: file.write(json.dumps(row, ensure_ascii=False) + '\n')
            file.flush(); os.fsync(file.fileno())
        result.extend(fresh)
        if start % 40 == 0:
            print(f'{path.name}: {start + len(batch)}/{len(rows)}', flush=True)
    temporary = path.with_suffix('.json.tmp')
    with temporary.open('x', encoding='utf-8') as file:
        json.dump(result, file, ensure_ascii=False)
        file.flush(); os.fsync(file.fileno())
    os.replace(temporary, path)
    del model
    torch.cuda.empty_cache()
    return result

def partition(row):
    return int(hashlib.sha256(('p08-rm|' + row['group']).encode()).hexdigest(), 16) % 5

def pairs(rows, validation=False):
    result = []
    for row in rows:
        if (partition(row) == 0) != validation:
            continue
        good = [s for s, c in zip(row['answers'], row['correct']) if c]
        bad = [s for s, c in zip(row['answers'], row['correct']) if not c]
        # Hasta cuatro parejas por aviso; pueden compartir respuestas y componente.
        if good and bad:
            for k in range(min(4, len(good) * len(bad))):
                result.append((row['group'], row['prompt'], good[k % len(good)], bad[(k // len(good)) % len(bad)]))
    return result

def encode_pair(prompt, answer):
    messages = [{'role': 'user', 'content': prompt}, {'role': 'assistant', 'content': answer}]
    return tok.apply_chat_template(messages, tokenize=True, add_generation_prompt=False, return_dict=True)['input_ids']

def batch_scores(model, head, rows):
    encoded = [encode_pair(p, a) for p, a in rows]
    length = max(map(len, encoded))
    ids = torch.full((len(rows), length), tok.pad_token_id, dtype=torch.long, device=DEVICE)
    mask = torch.zeros_like(ids)
    for i, seq in enumerate(encoded):
        ids[i, :len(seq)] = torch.tensor(seq, device=DEVICE)
        mask[i, :len(seq)] = 1
    output = model(input_ids=ids, attention_mask=mask, output_hidden_states=True, logits_to_keep=1, use_cache=False)
    hidden = output.hidden_states[-1]
    last = hidden[torch.arange(len(rows), device=DEVICE), mask.sum(-1) - 1].float()
    return head(last).squeeze(-1)

def train_rm(training):
    if (OUT / 'reward_adapter').exists() or (OUT / 'reward_head.pt').exists():
        raise FileExistsError('Ya existe un reward model; conserva la ejecución y usa un directorio nuevo')
    # La fase de ajuste empieza con una semilla propia, independiente de la generación previa.
    torch.manual_seed(SEED)
    model = model_sft(trainable=True).train()
    head = torch.nn.Linear(model.config.hidden_size, 1, device=DEVICE, dtype=torch.float32)
    torch.nn.init.zeros_(head.weight); torch.nn.init.zeros_(head.bias)
    optim = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad] + list(head.parameters()), lr=1e-5)
    order = np.random.default_rng(SEED).permutation(len(training))
    losses = []
    for start in range(0, len(order), 4):
        chunk = [training[i] for i in order[start:start + 4]]
        inputs = [(prompt, answer) for _, prompt, chosen, rejected in chunk for answer in (chosen, rejected)]
        score = batch_scores(model, head, inputs).reshape(-1, 2)
        loss = F.softplus(score[:, 1] - score[:, 0]).mean()
        loss.backward()
        torch.nn.utils.clip_grad_norm_([p for p in model.parameters() if p.requires_grad] + list(head.parameters()), 1)
        optim.step(); optim.zero_grad(set_to_none=True)
        losses.append(loss.item())
        if start % 160 == 0:
            print('pares', start, '/', len(order), 'pérdida', losses[-1], flush=True)
    model.save_pretrained(OUT / 'reward_adapter')
    torch.save(head.state_dict(), OUT / 'reward_head.pt')
    (OUT / 'losses.json').write_text(json.dumps(losses), encoding='utf-8')
    return model.eval(), head.eval()

@torch.no_grad()
def evaluate(model, head, validation, dev_rows):
    from collections import defaultdict
    per_prompt = defaultdict(list)
    calibration = [[] for _ in range(5)]
    for start in range(0, len(validation), 4):
        chunk = validation[start:start + 4]
        flat = [(prompt, answer) for _, prompt, chosen, rejected in chunk for answer in (chosen, rejected)]
        scores = batch_scores(model, head, flat).reshape(-1, 2).cpu().numpy()
        for (pid, prompt, chosen, rejected), (a, b) in zip(chunk, scores):
            probability = float(1 / (1 + np.exp(np.clip(b - a, -60, 60))))
            length_diff = len(tok.encode(chosen, add_special_tokens=False)) - len(tok.encode(rejected, add_special_tokens=False))
            per_prompt[pid].append({'correct': int(a > b), 'probability': probability, 'length_diff': length_diff})
            calibration[min(4, int(probability * 5))].append(1)
    # Bin calibration needs both orders: negate the margin for the reverse label.
    bins = [{'n': 0, 'pred_sum': 0., 'target_sum': 0.} for _ in range(5)]
    for records in per_prompt.values():
        for rec in records:
            for probability, target in ((rec['probability'], 1), (1 - rec['probability'], 0)):
                b = bins[min(4, int(probability * 5))]
                b['n'] += 1; b['pred_sum'] += probability; b['target_sum'] += target
    for b in bins:
        b['pred_mean'] = b['pred_sum'] / b['n'] if b['n'] else None
        b['observed'] = b['target_sum'] / b['n'] if b['n'] else None

    prompt_acc = np.array([np.mean([r['correct'] for r in records]) for records in per_prompt.values()])
    rng = np.random.default_rng(SEED)
    indices = rng.integers(0, len(prompt_acc), (10000, len(prompt_acc)))
    lo, hi = np.percentile(prompt_acc[indices].mean(axis=1), [2.5, 97.5])
    by_length = {}
    all_pairs = [r for records in per_prompt.values() for r in records]
    for label, compare in [('chosen_shorter', lambda d: d < 0), ('equal', lambda d: d == 0),
                           ('chosen_longer', lambda d: d > 0)]:
        sub = [r['correct'] for r in all_pairs if compare(r['length_diff'])]
        by_length[label] = {'n': len(sub), 'accuracy': float(np.mean(sub)) if sub else None}

    flat = [(r['prompt'], a) for r in dev_rows for a in r['answers']]
    scores = []
    for start in range(0, len(flat), 8):
        scores.extend(batch_scores(model, head, flat[start:start + 8]).float().cpu().tolist())
    scores = np.array(scores).reshape(len(dev_rows), N)
    lengths = np.array([[len(tok.encode(a, add_special_tokens=False)) for a in r['answers']] for r in dev_rows])
    truth = np.array([[int(l04_domain_answer(a, r['gold'])) for a in r['answers']] for r in dev_rows])
    correlation = float(np.corrcoef(scores.ravel(), lengths.ravel())[0, 1]) if scores.std() and lengths.std() else None
    groups = sorted({row['group'] for row in dev_rows})
    members = [np.array([i for i, row in enumerate(dev_rows) if row['group'] == group]) for group in groups]
    curves = []
    for n in range(1, N + 1):
        # Permuting an iid pool before taking n preserves the best-of-n distribution;
        # averaging over 64 orders reduces Monte Carlo noise, not prompt uncertainty.
        values, rewards = [], []
        for i in range(len(dev_rows)):
            selected = [rng.permutation(N)[:n] for _ in range(64)]
            winners = [s[np.argmax(scores[i, s])] for s in selected]
            values.append(float(np.mean(truth[i, winners])))
            rewards.append(float(np.mean(scores[i, winners])))
        values = np.array(values)
        sums = np.array([values[index].sum() for index in members])
        counts = np.array([len(index) for index in members])
        idx = rng.integers(0, len(groups), (10000, len(groups)))
        interval = np.percentile(sums[idx].sum(axis=1) / counts[idx].sum(axis=1), [2.5, 97.5])
        curves.append({'n': n, 'reward': float(np.mean(rewards)), 'domain': float(values.mean()),
            'lo': float(interval[0]), 'hi': float(interval[1]),
            'kl_bound': float(np.log(n) - (n - 1) / n)})
    result = {'validation_groups': len(prompt_acc), 'validation_pairs': len(all_pairs),
        'accuracy_macro_group': float(prompt_acc.mean()), 'accuracy_macro_group_ci': [float(lo), float(hi)],
        'accuracy_micro_pair': float(np.mean([r['correct'] for r in all_pairs])),
        'by_length': by_length, 'calibration': bins,
        'calibration_unit': 'pares en ambos órdenes; no son observaciones independientes',
        'score_length_correlation': correlation,
        'best_of_n': curves, 'development_prompts': len(dev_rows),
        'model': MODEL, 'revision': REVISION, 'seed': SEED, 'generation': {'n': N, 'temperature': 0.8,
        'top_p': 0.95, 'top_k': 0, 'repetition_penalty': 1.0, 'max_new_tokens': 12},
        'scope': 'una ejecución corta; desarrollo, no prueba final',
        'labeling': 'identificador completo estricto', 'domain_eval': 'primera coincidencia CWE de p08-l04'}
    (OUT / 'results.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(result, ensure_ascii=False, indent=2), flush=True)

if __name__ == '__main__':
    if not ADAPTER.is_dir():
        raise RuntimeError('Primero regenera el adaptador SFT de p08-l04')
    train_rows, dev_rows = examples()
    paths = [OUT / 'samples_train.json', OUT / 'samples_dev.json']
    checked = []
    for rows, path in zip((train_rows, dev_rows), paths):
        manifest = sampling_manifest(rows)
        result, complete = verified_samples(rows, path, manifest)
        checked.append((rows, path, manifest, result, complete))
    train_rows, dev_rows = [result if complete else generate(rows, path, manifest, result)
                            for rows, path, manifest, result, complete in checked]
    training, validation = pairs(train_rows), pairs(train_rows, validation=True)
    coverage = {}
    for name, subset, is_validation in [('training', training, False), ('validation', validation, True)]:
        eligible = len({row['group'] for row in train_rows if (partition(row) == 0) == is_validation})
        represented = len({item[0] for item in subset})
        coverage[name] = {'eligible_groups': eligible, 'with_contrastive_pairs': represented,
                          'without_contrastive_pairs': eligible - represented, 'pairs': len(subset)}
    (OUT / 'pair-coverage.json').write_text(json.dumps(coverage, ensure_ascii=False, indent=2), encoding='utf-8')
    print('cobertura de pares:', coverage, flush=True)
    if not training or not validation:
        raise RuntimeError('No hay pares contrastivos suficientes')
    model, head = train_rm(training)
    evaluate(model, head, validation, dev_rows)
