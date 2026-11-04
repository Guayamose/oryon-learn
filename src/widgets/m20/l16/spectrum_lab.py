"""Espectros del checkpoint SFT de l15 y barrido LoRA sobre los mismos paquetes.

Dependencias: torch, transformers, safetensors, datasets, huggingface_hub.
ORYON_SFT_DIR apunta a la salida de l15; ORYON_ULTRACHAT_JSONL debe ser el
mismo archivo si se usaron datos locales. ORYON_SPECTRUM_DIR elige la salida.
ORYON_QUICK=1 limita el barrido a tres actualizaciones y tres capas para QA.
"""
import gc, hashlib, json, math, os, platform
from collections import OrderedDict
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F
from safetensors import safe_open
from transformers import AutoModelForCausalLM, AutoTokenizer
from datasets import load_dataset

ROOT = Path(os.getenv('ORYON_SFT_DIR', './oryon-sft'))
OUT = Path(os.getenv('ORYON_SPECTRUM_DIR', './oryon-lora-spectrum'))
LOCAL = os.getenv('ORYON_ULTRACHAT_JSONL', '')
QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
RANKS = [1, 2, 4, 8, 16, 32, 64]
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
torch.set_num_threads(1)

def file_hash(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''): h.update(chunk)
    return h.hexdigest()

def json_hash(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                     separators=(',', ':')).encode('utf-8')).hexdigest()

def read_packs(path, report):
    if file_hash(path) != report['training_packs_sha256']:
        raise ValueError('Los paquetes no corresponden al informe SFT')
    grouped = OrderedDict()
    with path.open(encoding='utf-8') as f:
        for line in f:
            row = json.loads(line)
            grouped.setdefault(int(row['update']), []).append(row)
    expected = report['training']
    if list(grouped) != [x['step'] for x in expected]:
        raise ValueError('Las actualizaciones no coinciden con el informe')
    for info, group in zip(expected, grouped.values(), strict=True):
        processed = sum(len(x['input_ids']) for x in group)
        targets = sum(sum(y != -100 for y in x['labels'][1:]) for x in group)
        if (processed != info['processed_tokens'] or targets != info['assistant_tokens']
                or len(group) != info['microbatches']):
            raise ValueError('Los contadores de un paquete no coinciden')
    return list(grouped.values())

def plain(tokenizer, text):
    special = tokenizer.added_tokens_decoder
    if any(t.special and t.content and t.content in text for t in special.values()):
        raise ValueError('Texto con marcador especial')
    ids = tokenizer.encode(text, add_special_tokens=False)
    if any(i in {k for k, v in special.items() if v.special} for i in ids):
        raise ValueError('El texto ordinario produjo un control')
    if tokenizer.decode(ids, skip_special_tokens=False, clean_up_tokenization_spaces=False) != text:
        raise ValueError('La tokenización no conserva el texto')
    return ids

def tokenize_messages(tokenizer, messages):
    ids, labels = [], []
    if tokenizer.convert_tokens_to_ids('<|im_start|>') != 1 or tokenizer.convert_tokens_to_ids('<|im_end|>') != 2:
        raise ValueError('No coinciden los controles de SmolLM2')
    for m in messages:
        role, content = m['role'], m['content']
        if role not in ('system', 'user', 'assistant'): raise ValueError('Rol desconocido')
        header = [1] + plain(tokenizer, role + '\n')
        body = plain(tokenizer, content)
        suffix = plain(tokenizer, '\n')
        ids.extend(header + body + [2] + suffix)
        labels.extend([-100] * len(header) + (body + [2] if role == 'assistant' else [-100] * (len(body) + 1)) + [-100] * len(suffix))
    return {'input_ids': ids, 'labels': labels, 'segment_lengths': [len(ids)]}

def validation_rows(tokenizer, report):
    expected = report['validation_messages_sha256']
    if not expected or len(set(expected)) != len(expected): raise ValueError('Reserva inválida')
    source = report['data']
    if source['kind'] == 'jsonl local':
        if not LOCAL or file_hash(LOCAL) != source['sha256']:
            raise ValueError('Proporciona el mismo ORYON_ULTRACHAT_JSONL de l15')
        def rows():
            with open(LOCAL, encoding='utf-8') as f:
                for line in f:
                    row = json.loads(line)
                    if row.get('split') == 'test_sft': yield row
        iterable = rows()
    elif source['kind'] == 'Hugging Face':
        if OFFLINE: raise ValueError('La reserva de l15 procede de streaming remoto; desactiva ORYON_OFFLINE para recuperarla')
        iterable = load_dataset(source['id'], split='test_sft', revision=source['revision'], streaming=True)
    else: raise ValueError('Origen SFT no admitido')
    wanted, found = set(expected), {}
    for row in iterable:
        try:
            messages = [{'role': m['role'], 'content': m['content']} for m in row['messages']]
            digest = json_hash(messages)
            if digest in wanted and digest not in found: found[digest] = tokenize_messages(tokenizer, messages)
            if len(found) == len(wanted): break
        except (ValueError, KeyError, TypeError): continue
    if len(found) != len(wanted): raise ValueError('No se recuperó exactamente la reserva de l15')
    return [found[h] for h in expected]

def batch(row):
    lengths = row['segment_lengths']
    if not lengths or sum(lengths) != len(row['input_ids']) or len(row['labels']) != len(row['input_ids']):
        raise ValueError('Paquete mal formado')
    groups = torch.tensor([i for i, n in enumerate(lengths) for _ in range(n)], device=DEVICE)
    positions = torch.tensor([[i for n in lengths for i in range(n)]], device=DEVICE)
    same = groups[:, None] == groups[None, :]
    mask = (same & torch.ones_like(same, dtype=torch.bool).tril())[None, None]
    return (torch.tensor([row['input_ids']], device=DEVICE), torch.tensor([row['labels']], device=DEVICE), positions, mask)

def loss_sum(model, row):
    ids, labels, pos, mask = batch(row)
    logits = model(input_ids=ids, attention_mask=mask, position_ids=pos, use_cache=False).logits
    target = labels[:, 1:]
    count = int((target != -100).sum())
    if not count: raise ValueError('Sin objetivos válidos')
    loss = F.cross_entropy(logits[:, :-1].float().reshape(-1, logits.shape[-1]), target.reshape(-1), ignore_index=-100, reduction='sum')
    return loss, count

@torch.inference_mode()
def validation(model, rows):
    model.eval(); total = 0.; count = 0
    for row in rows:
        loss, n = loss_sum(model, row); total += float(loss); count += n
    result = total / count
    if not math.isfinite(result): raise ValueError('La pérdida de validación no es finita')
    return {'nats_per_token': result, 'assistant_tokens': count}

class LoRALinear(nn.Module):
    def __init__(self, base, rank):
        super().__init__()
        self.base = base
        self.a = nn.Parameter(torch.empty(rank, base.in_features, device=base.weight.device))
        self.b = nn.Parameter(torch.zeros(base.out_features, rank, device=base.weight.device))
        nn.init.kaiming_uniform_(self.a, a=math.sqrt(5))
        self.scale = 1.0  # alpha = r, escala constante en todos los rangos.
    def forward(self, x):
        return self.base(x) + F.linear(F.linear(x, self.a), self.b) * self.scale
    @torch.no_grad()
    def singular_values(self):
        # QR reduce BA a una matriz r×r con los mismos valores singulares no nulos.
        _, rb = torch.linalg.qr(self.b.float(), mode='reduced')
        _, ra = torch.linalg.qr(self.a.float().T, mode='reduced')
        values = torch.linalg.svdvals(rb @ ra.T).cpu().tolist()
        if not all(math.isfinite(x) for x in values): raise ValueError('SVD de LoRA no finita')
        fro2 = float((self.b.float() @ self.a.float()).square().sum())
        if not math.isclose(sum(x*x for x in values), fro2, rel_tol=2e-4, abs_tol=1e-12):
            raise AssertionError('La SVD reducida no conserva la norma de BA')
        return values

def modules(model, layer):
    block = model.model.layers[layer]
    return {'q': (block.self_attn, 'q_proj'), 'k': (block.self_attn, 'k_proj'),
            'v': (block.self_attn, 'v_proj'), 'o': (block.self_attn, 'o_proj'),
            'up': (block.mlp, 'up_proj'), 'down': (block.mlp, 'down_proj')}

def train_rank(model, rank, packs, rows, layers, seed, config):
    torch.manual_seed(seed)
    if DEVICE.type == 'cuda': torch.cuda.manual_seed_all(seed)
    for parameter in model.parameters(): parameter.requires_grad_(False)
    for i in range(len(model.model.layers)):
        for owner, name in modules(model, i).values(): setattr(owner, name, LoRALinear(getattr(owner, name), rank))
    adapters = [p for p in model.parameters() if p.requires_grad]
    trainable = sum(p.numel() for p in adapters)
    opt = torch.optim.AdamW(adapters, lr=config['lr'], weight_decay=config['weight_decay'])
    if DEVICE.type == 'cuda':
        model.enable_input_require_grads(); model.gradient_checkpointing_enable()
    model.train(); counts = []
    for group in packs:
        opt.zero_grad(set_to_none=True); total = 0
        for row in group:
            loss, n = loss_sum(model, row); loss.backward(); total += n
        for p in adapters:
            if p.grad is not None: p.grad.div_(total)
        nn.utils.clip_grad_norm_(adapters, config['clip']); opt.step()
        counts.append(total)
    metrics = validation(model, rows)
    spectra = {}
    for i in layers:
        spectra[str(i)] = {name: getattr(owner, attr).singular_values() for name, (owner, attr) in modules(model, i).items()}
    result = {'rank': rank, 'alpha': rank, 'scale': 1., 'trainable_parameters': trainable,
              'updates': len(packs), 'supervised_tokens': sum(counts), 'validation': metrics,
              'singular_values': spectra}
    del opt, adapters
    return result

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report_path = ROOT / 'sft-report.json'
    report = json.loads(report_path.read_text(encoding='utf-8'))
    if report.get('checkpoint_saved') is False: raise ValueError('El ajuste de l15 no guardó checkpoint')
    checkpoint = ROOT / 'final' / 'model.safetensors'
    if not checkpoint.is_file(): raise FileNotFoundError(checkpoint)
    packs = read_packs(ROOT / 'sft-training-packs.jsonl', report)
    if QUICK: packs = packs[:3]
    model_id, revision = report['model'], report['revision']
    tokenizer = AutoTokenizer.from_pretrained(model_id, revision=revision, local_files_only=OFFLINE)
    rows = validation_rows(tokenizer, report)
    base = AutoModelForCausalLM.from_pretrained(model_id, revision=revision, local_files_only=OFFLINE, dtype=torch.float32, attn_implementation='sdpa').to(DEVICE)
    base.config.use_cache = False
    layers = sorted(set([0, len(base.model.layers)//2, len(base.model.layers)-1])) if QUICK else list(range(len(base.model.layers)))
    baseline = validation(base, rows)
    expected = report['before']['validation']['nats_per_token']
    if abs(baseline['nats_per_token'] - expected) > 2e-4:
        raise ValueError('La reserva recuperada no reproduce la pérdida inicial de l15')
    full = {}
    with safe_open(str(checkpoint), framework='pt', device='cpu') as saved:
        available = set(saved.keys())
        for i in layers:
            full[str(i)] = {}
            for key, (owner, name) in modules(base, i).items():
                prefix = 'self_attn' if key in ('q', 'k', 'v', 'o') else 'mlp'
                tensor_name = f'model.layers.{i}.{prefix}.{name}.weight'
                if tensor_name not in available: raise ValueError(f'Falta {tensor_name} en el checkpoint')
                delta = saved.get_tensor(tensor_name).to(DEVICE).float() - getattr(owner, name).weight.detach().float()
                values = torch.linalg.svdvals(delta).cpu().tolist()
                if not all(math.isfinite(x) for x in values): raise ValueError('SVD no finita')
                if not math.isclose(sum(x*x for x in values), float(delta.square().sum()), rel_tol=2e-4, abs_tol=1e-12):
                    raise AssertionError('La SVD no conserva la norma de la actualización')
                full[str(i)][key] = values
                del delta
    del base; gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    full_model = AutoModelForCausalLM.from_pretrained(ROOT / 'final', local_files_only=True,
                 dtype=torch.float32, attn_implementation='sdpa').to(DEVICE)
    full_model.config.use_cache = False
    full_validation = validation(full_model, rows)
    if abs(full_validation['nats_per_token'] - report['after']['validation']['nats_per_token']) > 2e-4:
        raise ValueError('El checkpoint no reproduce la pérdida final del informe de l15')
    del full_model; gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    results = []
    for rank in RANKS:
        torch.manual_seed(report['seed'])
        model = AutoModelForCausalLM.from_pretrained(model_id, revision=revision, local_files_only=OFFLINE, dtype=torch.float32, attn_implementation='sdpa').to(DEVICE)
        model.config.use_cache = False
        run = train_rank(model, rank, packs, rows, layers, report['seed'], report['config'])
        results.append(run)
        print('rango', rank, 'actualizaciones', run['updates'], 'NLL validación', run['validation']['nats_per_token'], flush=True)
        del model; gc.collect()
        if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    value = {'model': model_id, 'revision': revision, 'quick': QUICK, 'seed': report['seed'], 'layers': layers,
             'source_report_sha256': file_hash(report_path), 'checkpoint_sha256': file_hash(checkpoint),
             'training_packs_sha256': report['training_packs_sha256'], 'validation_messages_sha256': report['validation_messages_sha256'],
             'environment': {'python': platform.python_version(), 'torch': str(torch.__version__), 'device': str(DEVICE),
                             'dtype': 'float32', 'full_svd': 'torch.linalg.svdvals', 'lora_svd': 'QR reducido de B y A.T, SVD de R_B R_A.T'},
             'optimizer': {'kind': 'AdamW', 'lr': report['config']['lr'], 'weight_decay': report['config']['weight_decay'],
                           'clip': report['config']['clip'], 'adapter_dropout': 0.0, 'scale': 'alpha/r=1'},
             'full_sft_updates': len(report['training']), 'lora_updates': len(packs), 'baseline': baseline,
             'full_validation': full_validation, 'full_singular_values': full, 'lora_runs': results,
             'limitations': 'Un único ajuste, una semilla y una reserva. La SVD truncada optimiza error de pesos, no garantiza rendimiento. LoRA se entrena por separado y no es la SVD truncada. La prueba corta puede tener distinto presupuesto que un checkpoint completo.'}
    target = OUT / 'spectrum-report.json'
    target.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print('Informe:', target, flush=True)

if __name__ == '__main__': main()
