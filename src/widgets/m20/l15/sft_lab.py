"""SFT autocontenido de SmolLM2 con máscaras por turno y empaquetado aislado."""
import gc, hashlib, json, math, os, random
from pathlib import Path
from itertools import islice

import numpy as np
import torch
from torch.nn import functional as F
from datasets import load_dataset
from huggingface_hub import HfApi
from transformers import AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
OUT = Path(os.getenv('ORYON_SFT_DIR', './oryon-sft'))
LOCAL = os.getenv('ORYON_ULTRACHAT_JSONL', '')
MODEL = 'HuggingFaceTB/SmolLM2-135M'
MODEL_REV = '93efa2f097d58c2a74874c7e644dbc9b0cee75a2'
DATASET = 'HuggingFaceH4/ultrachat_200k'
DATA_REV = os.getenv('ORYON_SFT_DATA_REVISION', '')
IFEVAL_REV = os.getenv('ORYON_IFEVAL_REVISION', '')
IFEVAL_LOCAL = os.getenv('ORYON_IFEVAL_JSONL', '')
SEED = 1510
MAX_CONTEXT = 256 if QUICK else 1024
TRAIN_DOCS = 32 if QUICK else int(os.getenv('ORYON_SFT_DOCS', '5000'))
VAL_DOCS = 8 if QUICK else 128
EPOCHS = 1 if QUICK else 3
ACCUM = int(os.getenv('ORYON_SFT_ACCUM', '2' if QUICK else '4'))
if ACCUM < 1: raise ValueError('ORYON_SFT_ACCUM debe ser positivo')
MAX_UPDATES = int(os.getenv('ORYON_SFT_MAX_UPDATES', '4' if QUICK else '0'))
if MAX_UPDATES < 0: raise ValueError('ORYON_SFT_MAX_UPDATES debe ser no negativo')
IFEVAL_MAX_NEW_TOKENS = int(os.getenv('ORYON_IFEVAL_MAX_NEW_TOKENS', '64' if QUICK else '2048'))
if IFEVAL_MAX_NEW_TOKENS < 1: raise ValueError('ORYON_IFEVAL_MAX_NEW_TOKENS debe ser positivo')
N_EVAL = 8 if QUICK else 541
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
torch.set_num_threads(1)

def sha(text):
    return hashlib.sha256(text.encode('utf-8')).hexdigest()

def json_hash(value):
    return sha(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')))

def file_hash(path):
    digest = hashlib.sha256()
    with path.open('rb') as f:
        for part in iter(lambda: f.read(1024 * 1024), b''):
            digest.update(part)
    return digest.hexdigest()

def plain_ids(tokenizer, text):
    # Rechazar, en vez de interpretar, toda grafía registrada como token especial.
    if not isinstance(text, str):
        raise ValueError('El contenido del turno debe ser texto')
    forbidden = [item.content for item in tokenizer.added_tokens_decoder.values() if item.special]
    if any(marker and marker in text for marker in forbidden):
        raise ValueError('Un turno contiene la grafía de un token especial')
    ids = tokenizer.encode(text, add_special_tokens=False)
    special_ids = {i for i, item in tokenizer.added_tokens_decoder.items() if item.special}
    if any(i in special_ids for i in ids):
        raise ValueError('El tokenizador produjo un token de control desde texto ordinario')
    if tokenizer.decode(ids, skip_special_tokens=False, clean_up_tokenization_spaces=False) != text:
        raise ValueError('El contenido no admite ida y vuelta exacta')
    return ids

def render(tokenizer, messages, generation=False):
    start = tokenizer.convert_tokens_to_ids('<|im_start|>')
    end = tokenizer.convert_tokens_to_ids('<|im_end|>')
    if start != 1 or end != 2:
        raise ValueError('Esta plantilla exige los ID de SmolLM2')
    ids, labels = [], []
    for message in messages:
        role, text = message['role'], message['content']
        if role not in ('system', 'user', 'assistant'):
            raise ValueError('Rol no admitido')
        header = [start] + plain_ids(tokenizer, role + '\n')
        content = plain_ids(tokenizer, text)
        ids.extend(header + content + [end] + plain_ids(tokenizer, '\n'))
        labels.extend([-100] * len(header) + (content + [end] if role == 'assistant'
                                               else [-100] * (len(content) + 1))
                      + [-100] * len(plain_ids(tokenizer, '\n')))
    if generation:
        header = [start] + plain_ids(tokenizer, 'assistant\n')
        ids.extend(header); labels.extend([-100] * len(header))
    return ids, labels

def normalize_messages(row):
    messages = row.get('messages', [])
    result = []
    for m in messages:
        if (m.get('role') not in ('system', 'user', 'assistant')
                or not isinstance(m.get('content'), str) or not m['content'].strip()):
            raise ValueError('Formato de conversación desconocido')
        result.append({'role': m['role'], 'content': m['content']})
    if not result or not any(m['role'] == 'assistant' for m in result):
        raise ValueError('Conversación sin respuesta de asistente')
    return result

def prompt_fingerprints(messages):
    fingerprints = [sha(' '.join(m['content'].split()).casefold())
                    for m in messages if m['role'] == 'user']
    if not fingerprints: raise ValueError('Conversación sin turno de usuario')
    return fingerprints

def local_rows(path, split):
    with open(path, encoding='utf-8') as f:
        for line in f:
            row = json.loads(line)
            if row.get('split') == split:
                yield row

def data_source():
    if LOCAL:
        path = Path(LOCAL)
        if not path.is_file(): raise FileNotFoundError(path)
        digest = file_hash(path)
        return {'kind': 'jsonl local', 'sha256': digest}, lambda split: local_rows(path, split)
    if OFFLINE and not DATA_REV:
        raise ValueError('Sin red, fija ORYON_SFT_DATA_REVISION o proporciona ORYON_ULTRACHAT_JSONL')
    revision = DATA_REV or HfApi().dataset_info(DATASET, revision='main').sha
    if not revision: raise ValueError('No se pudo fijar la revisión del conjunto')
    def stream(split):
        return iter(load_dataset(DATASET, split=split, revision=revision, streaming=True))
    return {'kind': 'Hugging Face', 'id': DATASET, 'revision': revision,
            'license': 'MIT según la ficha del conjunto'}, stream

def collect(tokenizer, source, split, limit, banned):
    rows, rejected, seen = [], {}, set()
    for row in source(split):
        try:
            messages = normalize_messages(row)
            fingerprints = prompt_fingerprints(messages)
            if any(h in banned or h in seen for h in fingerprints):
                raise ValueError('solapamiento exacto de instrucciones')
            ids, labels = render(tokenizer, messages)
            if len(ids) > MAX_CONTEXT or sum(y != -100 for y in labels) == 0:
                raise ValueError('demasiado largo o sin objetivos')
            seen.update(fingerprints)
            rows.append({'id': row.get('prompt_id', json_hash(messages)),
                         'prompt_sha256': fingerprints, 'messages_sha256': json_hash(messages),
                         'messages': messages, 'ids': ids, 'labels': labels})
            if len(rows) == limit: break
        except ValueError as exc:
            key = str(exc); rejected[key] = rejected.get(key, 0) + 1
    if not rows: raise ValueError(f'No se obtuvieron conversaciones válidas en {split}')
    return rows, rejected

def packs(rows):
    result, current, length = [], [], 0
    for row in rows:
        n = len(row['ids'])
        if current and length + n > MAX_CONTEXT:
            result.append(current); current, length = [], 0
        current.append(row); length += n
    if current: result.append(current)
    return result

def batch(packed):
    ids, targets, positions, group = [], [], [], []
    for i, row in enumerate(packed):
        n = len(row['ids'])
        ids.extend(row['ids']); targets.extend(row['labels'])
        positions.extend(range(n)); group.extend([i] * n)
    ids = torch.tensor([ids], dtype=torch.long, device=DEVICE)
    targets = torch.tensor([targets], dtype=torch.long, device=DEVICE)
    positions = torch.tensor([positions], dtype=torch.long, device=DEVICE)
    groups = torch.tensor(group, device=DEVICE)
    same = groups[:, None] == groups[None, :]
    allowed = same & torch.ones_like(same, dtype=torch.bool).tril()
    return ids, targets, positions, allowed[None, None]

def token_loss(model, packed):
    ids, targets, positions, mask = batch(packed)
    logits = model(input_ids=ids, attention_mask=mask, position_ids=positions, use_cache=False).logits
    loss = F.cross_entropy(logits[:, :-1].float().reshape(-1, logits.shape[-1]),
                           targets[:, 1:].reshape(-1), ignore_index=-100, reduction='sum')
    count = int((targets[:, 1:] != -100).sum().item())
    if not count: raise ValueError('El paquete no tiene tokens supervisados')
    return loss, count

@torch.inference_mode()
def verify_packing(model, rows):
    if len(rows) < 2: raise ValueError('Se necesitan dos conversaciones para probar packing')
    first, second = rows[:2]
    if len(first['ids']) + len(second['ids']) > model.config.max_position_embeddings:
        raise ValueError('Dos conversaciones superan el límite del modelo en la prueba')
    model.eval()
    both_ids, _, both_pos, both_mask = batch([first, second])
    both = model(input_ids=both_ids, position_ids=both_pos, attention_mask=both_mask, use_cache=False).logits
    errors = []
    for row, offset in ((first, 0), (second, len(first['ids']))):
        ids, _, pos, mask = batch([row])
        separate = model(input_ids=ids, position_ids=pos, attention_mask=mask, use_cache=False).logits
        segment = both[:, offset:offset+len(row['ids'])]
        error = (segment.float() - separate.float()).abs()
        errors.append({'max_abs': float(error.max().item()), 'mean_abs': float(error.mean().item()),
                       'allclose': bool(torch.allclose(segment, separate, atol=2e-4, rtol=2e-4))})
    changed = both_ids.clone()
    changed[0, 0] = (int(changed[0, 0]) + 7) % model.config.vocab_size
    changed_logits = model(input_ids=changed, position_ids=both_pos, attention_mask=both_mask, use_cache=False).logits
    cross = (both[:, len(first['ids']):].float() - changed_logits[:, len(first['ids']):].float()).abs()
    cross_max = float(cross.max().item())
    print('Diagnóstico packing:', errors, 'máximo al alterar primer bloque:', cross_max, flush=True)
    if not all(row['allclose'] for row in errors) or cross_max > 1e-6:
        raise AssertionError('La prueba de aislamiento o comparación de logits falló')
    return {'packing_logits_verified': True, 'n1': len(first['ids']), 'n2': len(second['ids']),
            'logit_errors': errors, 'atol': 2e-4, 'rtol': 2e-4,
            'cross_block_change_max': cross_max, 'cross_block_atol': 1e-6,
            'dtype': str(both.dtype)}

@torch.inference_mode()
def validation_nll(model, rows):
    model.eval(); total = count = 0
    for row in rows:
        loss, n = token_loss(model, [row])
        total += float(loss.item()); count += n
    return {'nll_nats': total, 'assistant_tokens': count, 'nats_per_token': total / count}

def stop_reason(ids, max_new_tokens, eos_ids):
    if ids and ids[-1] in eos_ids: return 'eos'
    if len(ids) >= max_new_tokens: return 'limite'
    return 'otro'

@torch.inference_mode()
def generate(model, tokenizer, prompt, max_new_tokens=None):
    ids, _ = render(tokenizer, [{'role': 'user', 'content': prompt}], generation=True)
    if len(ids) > MAX_CONTEXT - 1: raise ValueError('Prompt de evaluación demasiado largo')
    if max_new_tokens is None: max_new_tokens = 64 if QUICK else 256
    if max_new_tokens < 1: raise ValueError('El límite de generación debe ser positivo')
    if len(ids) + max_new_tokens > model.config.max_position_embeddings:
        raise ValueError('Prompt y límite de generación superan el contexto del modelo')
    x = torch.tensor([ids], device=DEVICE)
    out = model.generate(x, do_sample=False, max_new_tokens=max_new_tokens,
                         eos_token_id=[0, 2], pad_token_id=0)
    result = out[0, x.shape[1]:].tolist()
    return {'text': tokenizer.decode(result, skip_special_tokens=True),
            'token_ids': result, 'ended_with': result[-1] if result else None,
            'stop_reason': stop_reason(result, max_new_tokens, [0, 2])}

def verify_ifeval(row, response):
    try:
        from instruction_following_eval import evaluation_lib
        import langdetect
    except ImportError:
        return {'available': False, 'reason': 'Falta el paquete oficial instruction_following_eval'}
    kwargs = [{k: v for k, v in x.items() if v is not None} for x in row['kwargs']]
    item = evaluation_lib.InputExample(key=row['key'], prompt=row['prompt'],
                    instruction_id_list=row['instruction_id_list'], kwargs=kwargs)
    lookup = {row['prompt']: response['text']}
    seed = int(json_hash([SEED, row['key']])[:8], 16)
    previous_rng, previous_langdetect = random.getstate(), langdetect.DetectorFactory.seed
    try:
        random.seed(seed); langdetect.DetectorFactory.seed = seed
        strict = evaluation_lib.test_instruction_following_strict(item, lookup)
        loose = evaluation_lib.test_instruction_following_loose(item, lookup)
    finally:
        random.setstate(previous_rng); langdetect.DetectorFactory.seed = previous_langdetect
    return {'available': True, 'instruction_ids': row['instruction_id_list'],
            'strict': strict.follow_instruction_list, 'loose': loose.follow_instruction_list,
            'failed_strict_ids': [key for key, passed in zip(row['instruction_id_list'], strict.follow_instruction_list) if not passed],
            'failed_loose_ids': [key for key, passed in zip(row['instruction_id_list'], loose.follow_instruction_list) if not passed]}

def sample_validation(model, tokenizer, rows):
    results = []
    for row in rows:
        prompt = next(m['content'] for m in row['messages'] if m['role'] == 'user')
        response = generate(model, tokenizer, prompt)
        response['verification'] = {'available': False, 'reason': 'Validación UltraChat sin verificadores IFEval'}
        results.append(response)
    return results

def official_ifeval(model, tokenizer, cases):
    try:
        from instruction_following_eval import evaluation_lib
    except ImportError:
        return {'available': False, 'reason': 'Falta el paquete oficial instruction_following_eval'}
    outputs = []
    for row in cases:
        response = generate(model, tokenizer, row['prompt'], IFEVAL_MAX_NEW_TOKENS)
        verification = verify_ifeval(row, response)
        outputs.append({'key': row['key'], 'response': response,
                        'strict': verification['strict'], 'loose': verification['loose']})
    result = {'available': True, 'cases': outputs,
              'truncated_at_limit': sum(x['response']['stop_reason'] == 'limite' for x in outputs)}
    for mode in ('strict', 'loose'):
        result[mode + '_prompt_accuracy'] = sum(all(x[mode]) for x in outputs) / len(outputs)
        result[mode + '_instruction_accuracy'] = sum(sum(x[mode]) for x in outputs) / sum(len(x[mode]) for x in outputs)
    return result

def main():
    random.seed(SEED); np.random.seed(SEED); torch.manual_seed(SEED)
    if DEVICE.type == 'cuda': torch.cuda.manual_seed_all(SEED)
    OUT.mkdir(parents=True, exist_ok=True)
    tok = AutoTokenizer.from_pretrained(MODEL, revision=MODEL_REV, local_files_only=OFFLINE)
    meta, source = data_source()
    if IFEVAL_LOCAL:
        path = Path(IFEVAL_LOCAL)
        with path.open(encoding='utf-8') as f:
            eval_rows = [json.loads(line) for line in f if line.strip()]
        eval_source = {'kind': 'jsonl local', 'sha256': file_hash(path),
                       'note': 'Comprueba que el archivo corresponda al conjunto oficial IFEval.'}
    else:
        if OFFLINE and not IFEVAL_REV:
            raise ValueError('Fija ORYON_IFEVAL_REVISION o usa ORYON_IFEVAL_JSONL sin red')
        eval_revision = IFEVAL_REV or HfApi().dataset_info('google/IFEval', revision='main').sha
        if not eval_revision: raise ValueError('No se pudo fijar la revisión de IFEval')
        eval_rows = load_dataset('google/IFEval', split='train', revision=eval_revision, streaming=True)
        eval_source = {'kind': 'Hugging Face', 'id': 'google/IFEval', 'revision': eval_revision}
    cases, eval_rejected = [], 0
    for row in eval_rows:
        try:
            ids, _ = render(tok, [{'role': 'user', 'content': row['prompt']}], generation=True)
            if len(ids) >= MAX_CONTEXT: raise ValueError('Prompt de evaluación largo')
            cases.append(row)
            if len(cases) == N_EVAL: break
        except ValueError:
            eval_rejected += 1
    if not cases: raise ValueError('IFEval sin preguntas')
    forbidden = {sha(' '.join(x['prompt'].split()).casefold()) for x in cases}
    val, val_rejected = collect(tok, source, 'test_sft', VAL_DOCS, forbidden)
    forbidden.update(h for x in val for h in x['prompt_sha256'])
    train, train_rejected = collect(tok, source, 'train_sft', TRAIN_DOCS, forbidden)
    sample_rows = val[:min(4, len(val))]
    checkpoint_prompts = [next(m['content'] for m in r['messages'] if m['role'] == 'user') for r in sample_rows]
    model = AutoModelForCausalLM.from_pretrained(MODEL, revision=MODEL_REV,
                         local_files_only=OFFLINE, dtype=torch.float32, attn_implementation='sdpa').to(DEVICE)
    print('Precisión de parámetros:', next(model.parameters()).dtype, flush=True)
    model.config.use_cache = False
    short = sorted(train, key=lambda x: len(x['ids']))
    check = verify_packing(model, short)
    if os.getenv('ORYON_SFT_DIAG_ONLY') == '1':
        print('Diagnóstico terminado:', check, flush=True)
        return
    packed_ids, packed_labels, packed_positions, _ = batch(short[:2])
    trl_batch = {'input_ids': packed_ids[0].tolist(), 'labels': packed_labels[0].tolist(),
                 'position_ids': packed_positions[0].tolist(),
                 'segment_lengths': [len(x['ids']) for x in short[:2]],
                 'message_sha256': [x['messages_sha256'] for x in short[:2]]}
    (OUT / 'sft-trl-batch.json').write_text(json.dumps(trl_batch, ensure_ascii=False), encoding='utf-8')
    del packed_ids, packed_labels, packed_positions
    before = {'validation': validation_nll(model, val),
              'samples': sample_validation(model, tok, sample_rows),
              'ifeval': official_ifeval(model, tok, cases)}
    model.train()
    if DEVICE.type == 'cuda': model.gradient_checkpointing_enable()
    optimizer = torch.optim.AdamW(model.parameters(), lr=2e-5, weight_decay=.01)
    log, snapshots, steps = [], [], 0
    packs_path = OUT / 'sft-training-packs.jsonl'
    pack_stream = packs_path.open('w', encoding='utf-8')
    sample_steps = {1, 2, 4} if QUICK else {25, 100, 300}
    for epoch in range(EPOCHS):
        order = list(train); random.Random(SEED + epoch).shuffle(order)
        groups = packs(order)
        optimizer.zero_grad(set_to_none=True); tokens = 0; processed = 0; batches = 0; nll_sum = 0.
        for i, pack in enumerate(groups):
            pack_stream.write(json.dumps({'epoch': epoch + 1, 'update': steps + 1,
                'input_ids': [x for row in pack for x in row['ids']],
                'labels': [x for row in pack for x in row['labels']],
                'segment_lengths': [len(row['ids']) for row in pack],
                'messages_sha256': [row['messages_sha256'] for row in pack]}) + '\n')
            # El gradiente se suma en unidades de pérdida, y se divide por el
            # número total de tokens al actualizar, no por microbatch.
            loss, n = token_loss(model, pack)
            nll_sum += float(loss.detach().item())
            loss.backward(); tokens += n; processed += sum(len(row['ids']) for row in pack); batches += 1
            if batches == ACCUM or i == len(groups)-1:
                for parameter in model.parameters():
                    if parameter.grad is not None: parameter.grad.div_(tokens)
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.)
                optimizer.step(); optimizer.zero_grad(set_to_none=True)
                steps += 1; log.append({'epoch': epoch + 1, 'step': steps, 'assistant_tokens': tokens,
                                        'processed_tokens': processed, 'microbatches': batches,
                                        'nll_nats_sum': nll_sum, 'nats_per_token': nll_sum / tokens})
                tokens = processed = batches = 0; nll_sum = 0.
                if steps in sample_steps:
                    model.eval()
                    snapshots.append({'step': steps, 'samples': sample_validation(model, tok, sample_rows)})
                    model.train()
                if MAX_UPDATES and steps >= MAX_UPDATES: break
        if MAX_UPDATES and steps >= MAX_UPDATES: break
    pack_stream.close()
    after = {'validation': validation_nll(model, val),
             'samples': sample_validation(model, tok, sample_rows),
             'ifeval': official_ifeval(model, tok, cases)}
    checkpoint = OUT / 'final'
    skip_save = os.getenv('ORYON_SFT_SKIP_SAVE') == '1'
    if not skip_save:
        model.save_pretrained(checkpoint, safe_serialization=True)
        tok.save_pretrained(checkpoint)
    report = {'model': MODEL, 'revision': MODEL_REV, 'quick': QUICK, 'seed': SEED,
              'checkpoint_saved': not skip_save,
              'data': meta, 'ifeval_source': eval_source, 'ifeval_rejected': eval_rejected,
              'ifeval_keys': [c['key'] for c in cases], 'ifeval_requested': N_EVAL,
              'train_ids': [x['id'] for x in train], 'validation_ids': [x['id'] for x in val],
              'train_messages_sha256': [x['messages_sha256'] for x in train],
              'validation_messages_sha256': [x['messages_sha256'] for x in val],
              'rejected_train': train_rejected, 'rejected_validation': val_rejected,
              'overlap_policy': 'Solo se excluyen coincidencias exactas tras normalización de espacios y mayúsculas; no detecta paráfrasis.',
              'prompts': checkpoint_prompts, 'sample_source': 'validación UltraChat test_sft',
              'sample_keys': [r['id'] for r in sample_rows], 'packing_check': check,
              'trl_batch_sha256': json_hash(trl_batch),
              'training_packs_sha256': file_hash(packs_path),
              'generation': {'seed': SEED, 'do_sample': False, 'max_new_tokens': 64 if QUICK else 256,
                             'eos_token_ids': [0, 2], 'template': '<|im_start|>user' + chr(10) + '{texto}<|im_end|>' + chr(10) + '<|im_start|>assistant' + chr(10)},
              'ifeval_generation': {'seed': SEED, 'do_sample': False, 'max_new_tokens': IFEVAL_MAX_NEW_TOKENS,
                             'eos_token_ids': [0, 2], 'template': '<|im_start|>user' + chr(10) + '{texto}<|im_end|>' + chr(10) + '<|im_start|>assistant' + chr(10),
                             'verifier_seed_rule': 'primeros 32 bits SHA-256 de [semilla, clave] para random y langdetect'},
              'before': before, 'after': after, 'snapshots': snapshots, 'training': log,
              'config': {'epochs': EPOCHS, 'context': MAX_CONTEXT, 'accumulation': ACCUM,
                         'max_updates': MAX_UPDATES, 'update_limit_reached': bool(MAX_UPDATES and steps >= MAX_UPDATES),
                         'optimizer': 'AdamW', 'lr': 2e-5, 'weight_decay': .01,
                         'clip': 1., 'dtype': 'float32', 'torch': str(torch.__version__)},
              'limitations': 'Evaluación corta y una semilla no demuestran mejoras generales ni ausencia de contaminación aproximada.'}
    (OUT / 'sft-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Packing:', json.dumps(report['packing_check'], ensure_ascii=False))
    print('Conversaciones train/validación:', len(report['train_ids']), len(report['validation_ids']))
    print('Actualizaciones:', len(report['training']), 'tokens procesados:', sum(s['processed_tokens'] for s in report['training']),
          'tokens supervisados:', sum(s['assistant_tokens'] for s in report['training']))
    print('NLL validación antes/después:', report['before']['validation'], report['after']['validation'])
    del model, optimizer; gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    print('Informe:', OUT / 'sft-report.json')

if __name__ == '__main__':
    main()
