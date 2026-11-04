"""LoRA propio sobre Qwen2.5-0.5B-Instruct y contraste de capa con PEFT."""
import copy, gc, hashlib, json, math, os, random
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F
from datasets import load_dataset
from huggingface_hub import HfApi
from safetensors.torch import save_file, load_file
from transformers import AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
OUT = Path(os.getenv('ORYON_LORA_DIR', './oryon-lora'))
LOCAL = os.getenv('ORYON_ULTRACHAT_JSONL', '')
MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REV = '7ae557604adf67be50417f59c2c2f167def9a775'
DATASET = 'HuggingFaceH4/ultrachat_200k'
SEED = 1610
RANK = int(os.getenv('ORYON_LORA_RANK', '4' if QUICK else '16'))
ALPHA = float(os.getenv('ORYON_LORA_ALPHA', str(RANK)))
MAX_LEN = 256 if QUICK else 512
TRAIN_DOCS = 6 if QUICK else int(os.getenv('ORYON_LORA_DOCS', '1024'))
VAL_DOCS = 4 if QUICK else 128
EPOCHS = 1 if QUICK else 3
MAX_UPDATES = 2 if QUICK else 0
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
DTYPE = torch.bfloat16 if DEVICE.type == 'cuda' else torch.float32
if RANK < 1 or not math.isfinite(ALPHA) or ALPHA <= 0 or TRAIN_DOCS < 1:
    raise ValueError('El rango, la escala y el número de documentos deben ser positivos')
torch.set_num_threads(1)

def sha_bytes(data):
    return hashlib.sha256(data).hexdigest()

def sha_json(value):
    return sha_bytes(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf-8'))

def file_hash(path):
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for block in iter(lambda: source.read(1024 * 1024), b''): digest.update(block)
    return digest.hexdigest()

class LoRALinear(nn.Module):
    def __init__(self, base, rank, alpha, dropout=0.0):
        super().__init__()
        if not isinstance(base, nn.Linear) or rank < 1 or not math.isfinite(alpha) or alpha <= 0 or not 0 <= dropout < 1:
            raise ValueError('Capa, rango, escala o dropout inválidos')
        self.base = base
        self.base.requires_grad_(False)
        self.rank, self.alpha, self.scale = rank, alpha, alpha / rank
        self.dropout = nn.Dropout(dropout)
        self.A = nn.Linear(base.in_features, rank, bias=False, device=base.weight.device, dtype=torch.float32)
        self.B = nn.Linear(rank, base.out_features, bias=False, device=base.weight.device, dtype=torch.float32)
        nn.init.kaiming_uniform_(self.A.weight, a=math.sqrt(5))
        nn.init.zeros_(self.B.weight)
        self.merged = False
        self._original = None

    def forward(self, x):
        y = self.base(x)
        if self.merged: return y
        update = self.B(self.A(self.dropout(x.to(self.A.weight.dtype)))) * self.scale
        return (y + update).to(y.dtype)

    def train(self, mode=True):
        if mode and self.merged: raise RuntimeError('Desfusiona antes de entrenar')
        return super().train(mode)

    @torch.no_grad()
    def merge(self):
        if self.training: raise RuntimeError('Fusiona solo en evaluación, sin dropout activo')
        if self.merged: raise RuntimeError('El adaptador ya está fusionado')
        self._original = self.base.weight.detach().clone()
        delta = (self.B.weight @ self.A.weight) * self.scale
        self.base.weight.copy_((self.base.weight.float() + delta).to(self.base.weight.dtype))
        self.merged = True

    @torch.no_grad()
    def unmerge(self):
        if not self.merged: raise RuntimeError('El adaptador no está fusionado')
        self.base.weight.copy_(self._original)
        self._original = None
        self.merged = False

def plain(tok, text):
    markers = [x.content for x in tok.added_tokens_decoder.values() if x.special and x.content]
    if any(marker in text for marker in markers): raise ValueError('Texto con marcador de control')
    ids = tok.encode(text, add_special_tokens=False)
    special = {i for i, item in tok.added_tokens_decoder.items() if item.special}
    if any(i in special for i in ids) or tok.decode(ids, skip_special_tokens=False, clean_up_tokenization_spaces=False) != text:
        raise ValueError('Texto no reversible o interpretado como control')
    return ids

def render(tok, messages):
    start, end = tok.convert_tokens_to_ids('<|im_start|>'), tok.convert_tokens_to_ids('<|im_end|>')
    if start == tok.unk_token_id or end == tok.unk_token_id: raise ValueError('Faltan controles de Qwen')
    ids, labels = [], []
    for m in messages:
        role, content = m.get('role'), m.get('content')
        if role not in ('system', 'user', 'assistant') or not isinstance(content, str) or not content.strip():
            raise ValueError('Turno inválido')
        header, body, newline = [start] + plain(tok, role + '\n'), plain(tok, content), plain(tok, '\n')
        ids += header + body + [end] + newline
        labels += [-100] * len(header) + (body + [end] if role == 'assistant' else [-100] * (len(body) + 1)) + [-100] * len(newline)
    if not any(m['role'] == 'user' for m in messages) or not any(x != -100 for x in labels[1:]) or len(ids) > MAX_LEN:
        raise ValueError('Sin usuario, sin objetivo o fuera de contexto')
    return {'ids': ids, 'labels': labels}

def source_rows():
    if LOCAL:
        path = Path(LOCAL)
        digest = file_hash(path)
        def rows(split):
            with path.open(encoding='utf-8') as f:
                for line in f:
                    if line.strip():
                        row = json.loads(line)
                        if row.get('split') == split: yield row
        return rows, {'kind': 'jsonl local', 'sha256': digest}
    revision = os.getenv('ORYON_SFT_DATA_REVISION', '')
    if OFFLINE and not revision: raise ValueError('Fija ORYON_SFT_DATA_REVISION o aporta ORYON_ULTRACHAT_JSONL')
    revision = revision or HfApi().dataset_info(DATASET, revision='main').sha
    if not revision: raise ValueError('No se pudo fijar la revisión de UltraChat')
    return lambda split: iter(load_dataset(DATASET, split=split, revision=revision, streaming=True)), {'kind': 'Hugging Face', 'id': DATASET, 'revision': revision}

def collect(tok, rows, split, count, forbidden):
    accepted, seen, rejected = [], set(), 0
    for item in rows(split):
        try:
            messages = item['messages']
            if not isinstance(messages, list) or any(not isinstance(m, dict) or not isinstance(m.get('content'), str) for m in messages):
                raise ValueError('Conversación inválida')
            fingerprints = {sha_bytes(' '.join(m['content'].split()).casefold().encode('utf-8')) for m in messages if m.get('role') == 'user'}
            if not fingerprints or fingerprints & (forbidden | seen): raise ValueError('Solapamiento exacto')
            encoded = render(tok, messages)
        except (KeyError, TypeError, ValueError):
            rejected += 1
            continue
        seen.update(fingerprints)
        encoded.update({'message_sha256': sha_json(messages), 'prompt_sha256': sorted(fingerprints)})
        accepted.append(encoded)
        if len(accepted) == count: break
    if not accepted: raise ValueError('La partición no contiene ejemplos utilizables')
    return accepted, seen, rejected

def inject(model, rank, alpha, dropout):
    names = []
    targets = {'q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'}
    for name, module in list(model.named_modules()):
        if name.rsplit('.', 1)[-1] not in targets or not isinstance(module, nn.Linear): continue
        parent_name, leaf = name.rsplit('.', 1)
        parent = model.get_submodule(parent_name)
        setattr(parent, leaf, LoRALinear(module, rank, alpha, dropout))
        names.append(name)
    if not names: raise ValueError('No se encontraron proyecciones previstas')
    return names

def token_loss(model, row):
    ids = torch.tensor([row['ids']], dtype=torch.long, device=DEVICE)
    labels = torch.tensor([row['labels']], dtype=torch.long, device=DEVICE)
    logits = model(input_ids=ids, use_cache=False).logits[:, :-1].float()
    target = labels[:, 1:]
    n = int((target != -100).sum())
    return F.cross_entropy(logits.reshape(-1, logits.shape[-1]), target.reshape(-1), ignore_index=-100, reduction='sum'), n

@torch.inference_mode()
def validation(model, rows):
    model.eval(); loss = count = 0
    for row in rows:
        value, n = token_loss(model, row); loss += float(value.item()); count += n
    return {'nll_nats': loss, 'supervised_tokens': count, 'nats_per_token': loss / count}

@torch.no_grad()
def compare_peft(layer):
    from peft import LoraConfig, __version__ as peft_version
    from peft.tuners.lora.layer import Linear as PeftLinear
    cfg = LoraConfig(r=layer.rank, lora_alpha=layer.alpha, lora_dropout=0.0, bias='none')
    ref = PeftLinear(copy.deepcopy(layer.base), 'default', cfg, r=layer.rank, lora_alpha=layer.alpha).to(DEVICE).eval()
    ref.lora_A['default'].to(dtype=torch.float32)
    ref.lora_B['default'].to(dtype=torch.float32)
    ref.lora_A['default'].weight.copy_(layer.A.weight)
    ref.lora_B['default'].weight.copy_(layer.B.weight)
    gen = torch.Generator(device=DEVICE).manual_seed(SEED + 1)
    x = torch.randn((2, 3, layer.base.in_features), generator=gen, device=DEVICE, dtype=layer.base.weight.dtype)
    actual, expected = layer(x).float(), ref(x).float()
    error = float((actual - expected).abs().max().item())
    if not torch.allclose(actual, expected, atol=0.02 if DTYPE == torch.bfloat16 else 1e-5, rtol=0.01 if DTYPE == torch.bfloat16 else 1e-5):
        raise AssertionError('La capa propia y PEFT difieren más de la tolerancia declarada')
    del ref, x, actual, expected
    return {'peft_version': peft_version, 'max_abs': error, 'scope': 'Una proyección real q del modelo con los mismos pesos y entrada; no todo el modelo PEFT.'}

def main():
    random.seed(SEED); torch.manual_seed(SEED)
    if DEVICE.type == 'cuda': torch.cuda.manual_seed_all(SEED)
    OUT.mkdir(parents=True, exist_ok=True)
    tok = AutoTokenizer.from_pretrained(MODEL, revision=REV, local_files_only=OFFLINE)
    rows, origin = source_rows()
    val, val_prompts, val_rejected = collect(tok, rows, 'test_sft', VAL_DOCS, set())
    train, _, train_rejected = collect(tok, rows, 'train_sft', TRAIN_DOCS, val_prompts)
    model = AutoModelForCausalLM.from_pretrained(MODEL, revision=REV, local_files_only=OFFLINE,
               dtype=DTYPE, attn_implementation='sdpa').to(DEVICE)
    model.config.use_cache = False
    model.requires_grad_(False)
    model.eval()
    check_ids = torch.tensor([val[0]['ids']], device=DEVICE)
    with torch.no_grad():
        base_logits = model(input_ids=check_ids, use_cache=False).logits[:, -1].float().cpu()
    names = inject(model, RANK, ALPHA, 0.05)
    with torch.no_grad():
        initial_logits = model(input_ids=check_ids, use_cache=False).logits[:, -1].float().cpu()
    initial_error = float((base_logits - initial_logits).abs().max().item())
    if initial_error != 0: raise AssertionError('B = 0 no conservó la salida inicial')
    del base_logits, initial_logits, check_ids
    layers = [model.get_submodule(n) for n in names]
    trainable = [p for p in model.parameters() if p.requires_grad]
    expected = sum(RANK * (m.base.in_features + m.base.out_features) for m in layers)
    if sum(p.numel() for p in trainable) != expected: raise AssertionError('Parámetros entrenables inesperados')
    before = validation(model, val)
    if DEVICE.type == 'cuda': model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={'use_reentrant': False})
    opt = torch.optim.AdamW(trainable, lr=2e-4, weight_decay=0.0)
    steps = 0; logs = []; first_gradients = None
    for epoch in range(EPOCHS):
        order = list(train); random.Random(SEED + epoch).shuffle(order)
        for row in order:
            model.train(); opt.zero_grad(set_to_none=True)
            loss, n = token_loss(model, row); (loss / n).backward()
            if steps == 0:
                max_a = max(float(m.A.weight.grad.abs().max().item()) for m in layers)
                max_b = max(float(m.B.weight.grad.abs().max().item()) for m in layers)
                first_gradients = {'max_abs_A': max_a, 'max_abs_B': max_b}
                if max_a != 0: raise AssertionError('Con B inicial cero el gradiente de A debe ser cero')
            torch.nn.utils.clip_grad_norm_(trainable, 1.0); opt.step()
            steps += 1; logs.append({'step': steps, 'supervised_tokens': n, 'nats_per_token': float(loss.item() / n)})
            if MAX_UPDATES and steps >= MAX_UPDATES: break
        if MAX_UPDATES and steps >= MAX_UPDATES: break
    after = validation(model, val)
    del opt; gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    first = model.get_submodule(names[0])
    peft = compare_peft(first)
    sample = val[0]
    ids = torch.tensor([sample['ids']], device=DEVICE)
    with torch.no_grad():
        original = model(input_ids=ids, use_cache=False).logits[:, -1].float().cpu()
        for layer in layers: layer.merge()
        merged = model(input_ids=ids, use_cache=False).logits[:, -1].float().cpu()
        for layer in layers: layer.unmerge()
        restored = model(input_ids=ids, use_cache=False).logits[:, -1].float().cpu()
    if not all(torch.isfinite(x).all().item() for x in (original, merged, restored)):
        raise ValueError('La comparación de fusión produjo logits no finitos')
    merge_atol, merge_rtol = ((0.02, 0.01) if DTYPE == torch.bfloat16 else (1e-5, 1e-5))
    merge_error = float((original - merged).abs().max().item())
    merge_close = bool(torch.allclose(original, merged, atol=merge_atol, rtol=merge_rtol))
    if not merge_close:
        print('La fusión supera la tolerancia declarada; no se considera equivalente en esta ejecución.', flush=True)
    restore_error = float((original - restored).abs().max().item())
    if restore_error != 0: raise AssertionError('La desfusión no restauró exactamente los pesos')
    adapter = {name + '.' + side: getattr(model.get_submodule(name), side).weight.detach().cpu().contiguous()
               for name in names for side in ('A', 'B')}
    adapter_path = OUT / 'adapter.safetensors'
    save_file(adapter, str(adapter_path))
    loaded = load_file(str(adapter_path))
    if any(not torch.equal(adapter[k], loaded[k]) for k in adapter): raise AssertionError('El adaptador no se recuperó exactamente')
    with torch.no_grad():
        for name in names:
            for side in ('A', 'B'):
                weight = getattr(model.get_submodule(name), side).weight
                weight.zero_(); weight.copy_(loaded[name + '.' + side].to(weight.device))
        reloaded = model(input_ids=ids, use_cache=False).logits[:, -1].float().cpu()
    reload_error = float((original - reloaded).abs().max().item())
    if reload_error != 0: raise AssertionError('La recarga del adaptador no recuperó los logits')
    # Reutiliza los pesos base, sin mantener dos copias del modelo grande.
    for name in names:
        parent_name, leaf = name.rsplit('.', 1)
        parent = model.get_submodule(parent_name)
        setattr(parent, leaf, getattr(parent, leaf).base)
    from peft import LoraConfig, get_peft_model
    cfg = LoraConfig(r=RANK, lora_alpha=ALPHA, lora_dropout=0.05, bias='none',
                     target_modules=['q_proj', 'k_proj', 'v_proj', 'o_proj', 'gate_proj', 'up_proj', 'down_proj'])
    peft_model = get_peft_model(model, cfg).eval()
    with torch.no_grad():
        for name in names:
            layer = peft_model.get_submodule('base_model.model.' + name)
            layer.lora_A['default'].to(dtype=torch.float32)
            layer.lora_B['default'].to(dtype=torch.float32)
            layer.lora_A['default'].weight.copy_(loaded[name + '.A'].to(DEVICE))
            layer.lora_B['default'].weight.copy_(loaded[name + '.B'].to(DEVICE))
        peft_logits = peft_model(input_ids=ids, use_cache=False).logits[:, -1].float().cpu()
    peft_model_error = float((original - peft_logits).abs().max().item())
    if not torch.allclose(original, peft_logits, atol=0.02 if DTYPE == torch.bfloat16 else 1e-5,
                          rtol=0.01 if DTYPE == torch.bfloat16 else 1e-5):
        raise AssertionError('El modelo PEFT y el propio difieren más de la tolerancia declarada')
    report = {'model': MODEL, 'revision': REV, 'model_kind': 'postentrenado Instruct', 'dtype': str(DTYPE), 'seed': SEED,
              'data': origin, 'train_hashes': [r['message_sha256'] for r in train], 'validation_hashes': [r['message_sha256'] for r in val],
              'rejected': {'train': train_rejected, 'validation': val_rejected}, 'overlap': 'Exclusión exacta de turnos de usuario normalizados; no detecta paráfrasis.',
              'config': {'rank': RANK, 'alpha': ALPHA, 'dropout': 0.05, 'max_context': MAX_LEN, 'epochs': EPOCHS, 'max_updates': MAX_UPDATES, 'lr': 2e-4},
              'targets': names, 'trainable_parameters': expected, 'total_parameters': sum(p.numel() for p in model.parameters()),
              'training': logs, 'first_gradients': first_gradients, 'before': before, 'after': after, 'peft_layer_check': peft,
              'peft_model_max_abs_logits_last_token': peft_model_error,
              'initial_max_abs_logits_last_token': initial_error, 'merge_max_abs_logits_last_token': merge_error,
              'merge_allclose': merge_close, 'merge_tolerance': {'atol': merge_atol, 'rtol': merge_rtol},
              'unmerge_max_abs_logits_last_token': restore_error, 'reload_max_abs_logits_last_token': reload_error,
              'adapter_sha256': file_hash(adapter_path),
              'limitations': 'Instruct ya postentrenado; validación limitada y solapamiento semántico no excluido. La fusión en bf16 redondea y puede alterar logits.'}
    (OUT / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print('LoRA propio:', json.dumps(report, ensure_ascii=False), flush=True)
    del peft_model, model, trainable, layers, first, original, merged, restored, reloaded, peft_logits, adapter, loaded; gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()

if __name__ == '__main__':
    main()
