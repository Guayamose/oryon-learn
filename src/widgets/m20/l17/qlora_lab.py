"""SFT técnico comparando QLoRA NF4 y LoRA bfloat16 con datos reservados."""
import gc
import hashlib
import json
import os
import random
from importlib.metadata import version
from pathlib import Path
from collections.abc import Mapping

import numpy as np
import torch
from datasets import load_dataset
from huggingface_hub import HfApi
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
OUT = Path(os.getenv('ORYON_QLORA_DIR', './oryon-qlora'))
LOCAL_DATA = os.getenv('ORYON_QLORA_JSONL', '')
DATASET = 'glaiveai/glaive-code-assistant'
DATA_REV = '398ce053096475671e8d3872b8e5b28b59f8fcec'
SEED = 1717
MAX_CONTEXT = 512
TRAIN_COUNT, VAL_COUNT = (8, 4) if QUICK else (512, 64)
STEPS = 2 if QUICK else 200
ACCUM = 2 if QUICK else 4
LR = 2e-4
torch.set_num_threads(1)

def sha(text): return hashlib.sha256(text.encode('utf-8')).hexdigest()

def file_hash(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for part in iter(lambda: f.read(1024 * 1024), b''): h.update(part)
    return h.hexdigest()

def source():
    if LOCAL_DATA:
        path = Path(LOCAL_DATA)
        def read():
            with path.open(encoding='utf-8') as f:
                for line in f:
                    if line.strip(): yield json.loads(line)
        return read(), {'kind': 'JSONL local', 'sha256': file_hash(path)}
    if OFFLINE:
        raise ValueError('En modo offline proporciona ORYON_QLORA_JSONL con preguntas y respuestas.')
    data = load_dataset(DATASET, split='train', revision=DATA_REV, streaming=True)
    return iter(data), {'kind': 'Hugging Face streaming', 'id': DATASET, 'revision': DATA_REV,
                        'license': 'Apache-2.0', 'source': 'preguntas y soluciones sintéticas de Glaive'}

def examples(tokenizers):
    iterable, metadata = source()
    train, val, seen, rejected = [], [], set(), 0
    for row in iterable:
        q, a = row.get('question'), row.get('answer')
        if not isinstance(q, str) or not isinstance(a, str) or not q.strip() or not a.strip(): continue
        q, a = q.strip(), a.strip()
        # La selección por caracteres limita memoria antes de tokenizar.
        if len(q) > 600 or len(a) > 1000: continue
        key = sha(' '.join(q.split()).casefold())
        if key in seen: continue
        seen.add(key)
        record = {'question': q, 'answer': a, 'question_sha256': key,
                  'answer_sha256': sha(a)}
        try:
            for tok in tokenizers: encode(tok, record)
        except ValueError:
            rejected += 1
            continue
        if int(key[:8], 16) % 10 == 0:
            if len(val) < VAL_COUNT: val.append(record)
        elif len(train) < TRAIN_COUNT: train.append(record)
        if len(train) == TRAIN_COUNT and len(val) == VAL_COUNT: break
    if len(train) != TRAIN_COUNT or len(val) != VAL_COUNT:
        raise ValueError('No se obtuvieron suficientes filas únicas para ambas reservas')
    metadata['rejected_by_tokenizer'] = rejected
    return train, val, metadata

def encode(tokenizer, row):
    for content in (row['question'], row['answer']):
        if any(t and t in content for t in tokenizer.all_special_tokens):
            raise ValueError('Contenido con grafía de token especial')
    messages = [{'role': 'user', 'content': row['question']}]
    prefix = tokenizer.apply_chat_template(messages, tokenize=True, add_generation_prompt=True)
    full = tokenizer.apply_chat_template(messages + [{'role': 'assistant', 'content': row['answer']}],
                                         tokenize=True, add_generation_prompt=False)
    # Transformers puede devolver una lista o un BatchEncoding con input_ids.
    if isinstance(prefix, Mapping): prefix = prefix['input_ids']
    if isinstance(full, Mapping): full = full['input_ids']
    if full[:len(prefix)] != prefix or len(full) <= len(prefix):
        raise ValueError('La frontera de la plantilla no coincide')
    if len(full) > MAX_CONTEXT:
        raise ValueError('Ejemplo fuera del contexto; no se trunca el objetivo')
    return {'ids': full, 'prefix': prefix, 'labels': [-100] * len(prefix) + full[len(prefix):],
            'question_sha256': row['question_sha256'], 'answer_sha256': row['answer_sha256']}

def memory():
    torch.cuda.synchronize()
    free_bytes, total_bytes = torch.cuda.mem_get_info()
    return {'allocated_bytes': torch.cuda.memory_allocated(), 'reserved_bytes': torch.cuda.memory_reserved(),
            'peak_allocated_bytes': torch.cuda.max_memory_allocated(),
            'peak_reserved_bytes': torch.cuda.max_memory_reserved(),
            'device_free_bytes_snapshot': free_bytes, 'device_total_bytes': total_bytes}

def loss_for(model, row):
    ids = torch.tensor([row['ids']], dtype=torch.long, device='cuda')
    labels = torch.tensor([row['labels']], dtype=torch.long, device='cuda')
    targets = int((labels[:, 1:] != -100).sum().item())
    return model(input_ids=ids, labels=labels, use_cache=False).loss, targets

def evaluate(model, rows):
    model.eval()
    total, n = 0., 0
    with torch.no_grad():
        for row in rows:
            loss, count = loss_for(model, row)
            total += float(loss.item()) * count; n += count
    if not n: raise ValueError('No hay tokens supervisados en validación')
    return {'nats_sum': total, 'assistant_tokens': n, 'nats_per_token': total / n,
            'examples': len(rows)}

def sample(model, tokenizer, rows):
    model.eval()
    results = []
    with torch.no_grad():
        for row in rows[:2]:
            ids = torch.tensor([row['prefix']], dtype=torch.long, device='cuda')
            generated = model.generate(input_ids=ids, max_new_tokens=64, do_sample=False,
                                       pad_token_id=tokenizer.eos_token_id)[0, ids.shape[1]:].tolist()
            results.append({'question_sha256': row['question_sha256'],
                            'text': tokenizer.decode(generated, skip_special_tokens=True),
                            'token_ids': generated})
    return results

def run_case(name, model_id, revision, tokenizer, quantized, train, val, data_meta):
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED); torch.cuda.manual_seed_all(SEED)
    # Se exige el mismo conjunto de filas: no se descarta silenciosamente ninguna por modelo.
    train_rows = [encode(tokenizer, row) for row in train]
    val_rows = [encode(tokenizer, row) for row in val]
    torch.cuda.empty_cache(); torch.cuda.reset_peak_memory_stats()
    kwargs = {'revision': revision, 'local_files_only': OFFLINE, 'dtype': torch.bfloat16,
              'device_map': {'': 0}, 'attn_implementation': 'sdpa'}
    if quantized:
        kwargs['quantization_config'] = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type='nf4',
            bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)
    model = AutoModelForCausalLM.from_pretrained(model_id, **kwargs)
    load_memory = memory()
    quantization_observed = None
    if quantized:
        import bitsandbytes as bnb
        layers = [m for m in model.modules() if isinstance(m, bnb.nn.Linear4bit)]
        states = [getattr(m.weight, 'quant_state', None) for m in layers]
        if not layers or any(s is None or s.quant_type != 'nf4' or not s.nested for s in states):
            raise RuntimeError('No se verificó NF4 con doble cuantización en todas las capas Linear4bit')
        quantization_observed = {'linear4bit_layers': len(layers), 'quant_type': 'nf4',
                                 'nested': True, 'blocks': sorted(set(s.blocksize for s in states))}
    model.config.use_cache = False
    if quantized:
        model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=True,
                                                gradient_checkpointing_kwargs={'use_reentrant': False})
    else:
        model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={'use_reentrant': False})
    config = LoraConfig(r=16, lora_alpha=32, lora_dropout=.05, bias='none', task_type='CAUSAL_LM',
                        target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'])
    model = get_peft_model(model, config)
    trainable = [(name, p) for name, p in model.named_parameters() if p.requires_grad]
    if not trainable or any('lora_' not in name for name, _ in trainable):
        raise RuntimeError('Hay parámetros entrenables ajenos a los adaptadores')
    torch.cuda.reset_peak_memory_stats()
    before = evaluate(model, val_rows)
    before['samples'] = sample(model, tokenizer, val_rows)
    eval_before_memory = memory()
    if quantized:
        import bitsandbytes as bnb
        optimizer = bnb.optim.PagedAdamW32bit([p for _, p in trainable], lr=LR)
        optimizer_name = 'bitsandbytes PagedAdamW32bit'
    else:
        optimizer = torch.optim.AdamW([p for _, p in trainable], lr=LR)
        optimizer_name = 'torch AdamW'
    torch.cuda.reset_peak_memory_stats()
    model.train(); history = []
    order = list(range(len(train_rows))); random.Random(SEED).shuffle(order)
    for step in range(STEPS):
        optimizer.zero_grad(set_to_none=True); count = 0; seen = 0; nll = 0.
        for j in range(ACCUM):
            row = train_rows[order[(step * ACCUM + j) % len(order)]]
            loss, n = loss_for(model, row)
            (loss * n).backward(); count += n; seen += len(row['ids']); nll += float(loss.item()) * n
        for _, p in trainable:
            if p.grad is not None: p.grad.div_(count)
        torch.nn.utils.clip_grad_norm_([p for _, p in trainable], 1.)
        optimizer.step()
        history.append({'step': step + 1, 'processed_tokens': seen, 'assistant_tokens': count,
                        'nats_per_token': nll / count})
    train_memory = memory()
    torch.cuda.reset_peak_memory_stats()
    after = evaluate(model, val_rows)
    after['samples'] = sample(model, tokenizer, val_rows)
    eval_after_memory = memory()
    adapter_path = OUT / name / 'adapter'
    save_adapter = os.getenv('ORYON_QLORA_SKIP_SAVE') != '1'
    if save_adapter:
        model.save_pretrained(adapter_path, safe_serialization=True)
        tokenizer.save_pretrained(adapter_path)
    report = {'case': name, 'model': model_id, 'revision': revision, 'quick': QUICK, 'seed': SEED,
              'device_name': torch.cuda.get_device_name(0),
              'versions': {x: version(x) for x in ('torch', 'transformers', 'peft', 'bitsandbytes', 'datasets')},
              'data': data_meta, 'train_question_sha256': [x['question_sha256'] for x in train_rows],
              'val_question_sha256': [x['question_sha256'] for x in val_rows],
              'train_answer_sha256': [x['answer_sha256'] for x in train_rows],
              'val_answer_sha256': [x['answer_sha256'] for x in val_rows],
              'preview_questions': [row['question'] for row in val[:2]],
              'adapter_saved': save_adapter, 'adapter_path': str(adapter_path) if save_adapter else None,
              'config': {'max_context': MAX_CONTEXT, 'steps': STEPS, 'microbatches_per_step': ACCUM,
                         'learning_rate': LR, 'rank': 16, 'alpha': 32, 'dropout': .05,
                         'gradient_checkpointing': True, 'optimizer': optimizer_name,
                         'base': 'Lineales NF4 con doble cuantización' if quantized else 'bfloat16',
                         'compute_dtype': 'bfloat16'},
              'quantization_observed': quantization_observed,
              'trainable_parameters': sum(p.numel() for _, p in trainable),
              'memory_cuda': {'load': load_memory, 'before_eval': eval_before_memory,
                              'train': train_memory, 'after_eval': eval_after_memory},
              'before': before, 'after': after, 'training': history,
              'limitations': 'NLL de respuestas retenidas no verifica ejecución ni corrección del código; un ensayo pequeño no establece calidad general ni causa por precisión. Los picos de PyTorch excluyen asignaciones externas y el volcado del dispositivo es instantáneo, no un pico.'}
    path = OUT / f'{name}-report.json'
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(name, 'NLL antes/después:', before, after, 'pico entrenamiento:', train_memory, flush=True)
    del optimizer, model; gc.collect(); torch.cuda.empty_cache()
    return report

def main():
    if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():
        raise RuntimeError('Este laboratorio requiere GPU CUDA con bfloat16')
    try: import bitsandbytes
    except ImportError as exc: raise RuntimeError('Instala bitsandbytes compatible con tu versión de CUDA') from exc
    OUT.mkdir(parents=True, exist_ok=True)
    if QUICK:
        cases = [('qlora-0.5b', 'Qwen/Qwen2.5-0.5B-Instruct', True),
                 ('lora-bf16-0.5b', 'Qwen/Qwen2.5-0.5B-Instruct', False)]
    else:
        cases = [('qlora-3b', 'Qwen/Qwen2.5-3B-Instruct', True),
                 ('lora-bf16-0.5b', 'Qwen/Qwen2.5-0.5B-Instruct', False),
                 ('lora-bf16-1.5b', 'Qwen/Qwen2.5-1.5B-Instruct', False)]
    requested = os.getenv('ORYON_QLORA_CASE', '')
    if requested:
        cases = [case for case in cases if case[0] == requested]
        if not cases: raise ValueError('ORYON_QLORA_CASE no corresponde al modo seleccionado')
    ids = list(dict.fromkeys(case[1] for case in cases))
    fixed_revision = os.getenv('ORYON_QLORA_MODEL_REVISION', '')
    if fixed_revision and len(ids) != 1:
        raise ValueError('ORYON_QLORA_MODEL_REVISION solo admite un modelo por ejecución')
    if OFFLINE and not fixed_revision:
        raise ValueError('En modo offline fija ORYON_QLORA_MODEL_REVISION al snapshot exacto y elige un caso')
    revisions = {model_id: fixed_revision or HfApi().model_info(model_id, revision='main').sha for model_id in ids}
    tokenizers = {model_id: AutoTokenizer.from_pretrained(model_id, revision=revisions[model_id],
                                                          local_files_only=OFFLINE) for model_id in ids}
    train, val, meta = examples(list(tokenizers.values()))
    for name, model_id, quantized in cases:
        run_case(name, model_id, revisions[model_id], tokenizers[model_id], quantized, train, val, meta)

if __name__ == '__main__': main()
