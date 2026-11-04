"""SST-2: ajuste completo y subespacio aleatorio disperso, sin matriz P×d."""
import gc
import hashlib
import json
import math
import os
import random
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from huggingface_hub import hf_hub_download
from torch.func import functional_call
from torch.nn import functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
OUT = Path(os.getenv('ORYON_INTRINSIC_DIR', './oryon-intrinsic'))
MODELS = {
    'pythia': ('EleutherAI/pythia-70m', 'a39f36b100fe8a5377810d56c3f4789b9c53ac42'),
    'smol': ('HuggingFaceTB/SmolLM2-135M', '93efa2f097d58c2a74874c7e644dbc9b0cee75a2'),
}
DATA = 'stanfordnlp/sst2'
DATA_REV = '8a5c65785cdc5a2668e3dc7369986b0a4d50b5c5'
SEED = 1616
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
torch.set_num_threads(1)
CHUNK = 262144

def digest(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for part in iter(lambda: f.read(1024 * 1024), b''): h.update(part)
    return h.hexdigest()

def seed_for(name):
    return int.from_bytes(hashlib.sha256((str(SEED) + ':' + name).encode()).digest()[:8], 'little') % (2**63 - 1)

def codes(n, d, device, generator):
    # Una columna y un signo por fila; se regenera de forma idéntica en backward.
    raw = torch.randint(0, 2**31, (n,), generator=generator, device=device, dtype=torch.int64)
    return raw.bitwise_and(2**30 - 1).remainder(d), ((raw // (2**30)).to(torch.float32) * 2 - 1)

class Project(torch.autograd.Function):
    @staticmethod
    def forward(ctx, base, z, seed):
        ctx.shape, ctx.seed, ctx.d = base.shape, seed, z.numel()
        generator = torch.Generator(device=base.device).manual_seed(seed)
        output = torch.empty_like(base).view(-1)
        src = base.reshape(-1)
        for start in range(0, src.numel(), CHUNK):
            end = min(start + CHUNK, src.numel())
            idx, sign = codes(end - start, ctx.d, base.device, generator)
            output[start:end] = src[start:end] + z[idx] * sign / math.sqrt(ctx.d)
        return output.view(ctx.shape)

    @staticmethod
    def backward(ctx, grad):
        generator = torch.Generator(device=grad.device).manual_seed(ctx.seed)
        flat = grad.reshape(-1)
        result = torch.zeros(ctx.d, device=grad.device, dtype=grad.dtype)
        for start in range(0, flat.numel(), CHUNK):
            end = min(start + CHUNK, flat.numel())
            idx, sign = codes(end - start, ctx.d, grad.device, generator)
            result.scatter_add_(0, idx, flat[start:end] * sign / math.sqrt(ctx.d))
        return None, result, None

def projection_test():
    # Contrasta el backward contra matriz explícita y diferencias finitas.
    base = torch.zeros(7, dtype=torch.float64)
    z = torch.tensor([.1, -.2, .3], dtype=torch.float64, requires_grad=True)
    v = torch.arange(1, 8, dtype=torch.float64)
    out = Project.apply(base, z, 12)
    grad, = torch.autograd.grad((out * v).sum(), z)
    gen = torch.Generator().manual_seed(12)
    idx, sign = codes(7, 3, base.device, gen)
    matrix = torch.zeros(7, 3, dtype=torch.float64)
    matrix[torch.arange(7), idx] = sign.to(torch.float64) / math.sqrt(3)
    assert torch.allclose(out, matrix @ z, atol=1e-12)
    assert torch.allclose(grad, matrix.T @ v, atol=1e-12)
    assert torch.autograd.gradcheck(lambda q: Project.apply(base, q, 12), (z,), atol=1e-6)
    print('Proyección implícita: ida, transpuesta y diferencias finitas verificadas.', flush=True)

def rows(tokenizer):
    files = {name: hf_hub_download(DATA, f'default/sst2-{name}.parquet', repo_type='dataset',
                                    revision=DATA_REV, local_files_only=OFFLINE)
             for name in ('train', 'validation')}
    tables = {name: pd.read_parquet(path) for name, path in files.items()}
    rng = np.random.default_rng(SEED)
    va = rng.permutation(len(tables['validation']))
    count = 16 if QUICK else 400
    def normalized(text): return ' '.join(text.split()).casefold()
    seen = set()
    reserved = []
    for index in va:
        key = normalized(tables['validation'].iloc[int(index)]['sentence'])
        if key not in seen:
            seen.add(key); reserved.append(index)
        if len(reserved) == 2 * count: break
    if len(reserved) != 2 * count: raise ValueError('No hay suficientes ejemplos retenidos distintos')
    tr = []
    for index in rng.permutation(len(tables['train'])):
        key = normalized(tables['train'].iloc[int(index)]['sentence'])
        if key not in seen:
            seen.add(key); tr.append(index)
        if len(tr) == (8 if QUICK else 2048): break
    if len(tr) != (8 if QUICK else 2048): raise ValueError('No hay suficientes ejemplos train distintos')
    splits = {'train': tr, 'validation': reserved[:count], 'test': reserved[count:]}
    encoded, truncated = {}, {}
    prefix = tokenizer.encode('Review:', add_special_tokens=False)
    suffix = tokenizer.encode('\nSentiment:', add_special_tokens=False)
    room = 128 - len(prefix) - len(suffix)
    if room < 1: raise ValueError('La plantilla no cabe en el contexto')
    for name, indices in splits.items():
        table = tables['train' if name == 'train' else 'validation']
        encoded[name] = []
        truncated[name] = 0
        for index in indices:
            item = table.iloc[int(index)]
            review = tokenizer.encode(' ' + item['sentence'].strip(), add_special_tokens=False)
            truncated[name] += int(len(review) > room)
            ids = prefix + review[:room] + suffix
            assert len(ids) <= 128 and ids[-len(suffix):] == suffix
            encoded[name].append((ids, int(item['label']), int(item['idx'])))
    return encoded, {k: digest(v) for k, v in files.items()}, truncated

def score(model, sample, label_ids, params=None):
    ids, label, _ = sample
    x = torch.tensor([ids], device=DEVICE)
    kwargs = {'input_ids': x, 'use_cache': False}
    output = model(**kwargs) if params is None else functional_call(model, params, (), kwargs, tie_weights=True)
    logits = output.logits[0, -1, label_ids].float()
    return F.cross_entropy(logits[None], torch.tensor([label], device=DEVICE)), int(logits.argmax().item() == label)

def evaluate(model, samples, label_ids, z=None):
    with torch.no_grad():
        params = projected(model, z) if z is not None else None
        values = [score(model, item, label_ids, params) for item in samples]
    return {'accuracy': sum(v[1] for v in values) / len(values),
            'correct': sum(v[1] for v in values), 'n': len(values),
            'loss': sum(float(v[0]) for v in values) / len(values)}

def projected(model, z):
    return {name: Project.apply(param, z, seed_for(name)) for name, param in model.named_parameters()}

def run_case(model, samples, label_ids, d):
    random.seed(SEED); torch.manual_seed(SEED)
    for p in model.parameters(): p.requires_grad_(d is None)
    z = None if d is None else torch.nn.Parameter(torch.zeros(d, device=DEVICE))
    optim = torch.optim.AdamW(model.parameters() if d is None else [z],
                              lr=2e-5 if d is None else 1e-4, weight_decay=0.)
    steps = 2 if QUICK else 256
    model.train()
    for i in range(steps):
        optim.zero_grad(set_to_none=True)
        params = projected(model, z) if z is not None else None
        loss, _ = score(model, samples['train'][i % len(samples['train'])], label_ids, params)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters() if d is None else [z], 1.)
        optim.step()
        del params, loss
    model.eval()
    result = {'dimension': d, 'steps': steps,
              'validation': evaluate(model, samples['validation'], label_ids, z),
              'test': evaluate(model, samples['test'], label_ids, z)}
    del optim, z
    gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    return result

def main():
    projection_test()
    if os.getenv('ORYON_INTRINSIC_TEST_ONLY') == '1': return
    if DEVICE.type != 'cuda': raise RuntimeError('El barrido requiere GPU; usa ORYON_INTRINSIC_TEST_ONLY=1 para la prueba pequeña.')
    OUT.mkdir(parents=True, exist_ok=True)
    keys = os.getenv('ORYON_INTRINSIC_MODELS', 'pythia,smol').split(',')
    if not keys or any(k not in MODELS for k in keys) or len(set(keys)) != len(keys):
        raise ValueError('ORYON_INTRINSIC_MODELS admite pythia y smol sin duplicados')
    results = []
    hashes = None
    for key in keys:
        model_id, revision = MODELS[key]
        tok = AutoTokenizer.from_pretrained(model_id, revision=revision, local_files_only=OFFLINE)
        label_ids = [tok.encode(' negative', add_special_tokens=False), tok.encode(' positive', add_special_tokens=False)]
        if any(len(x) != 1 for x in label_ids): raise ValueError('Los verbalizadores deben ser un solo token')
        label_ids = [x[0] for x in label_ids]
        samples, hashes, truncated = rows(tok)
        cases = []
        for d in ([4, 16, 64] if QUICK else [8, 32, 128, 512, 2048]) + [None]:
            print('Modelo:', model_id, 'dimensión:', d if d else 'ajuste completo', flush=True)
            torch.manual_seed(SEED)
            model = AutoModelForCausalLM.from_pretrained(model_id, revision=revision, local_files_only=OFFLINE,
                                                          dtype=torch.float32, attn_implementation='sdpa').to(DEVICE)
            model.config.use_cache = False
            cases.append(run_case(model, samples, label_ids, d))
            del model; gc.collect(); torch.cuda.empty_cache()
        results.append({'model': model_id, 'model_revision': revision, 'label_ids': label_ids,
                        'truncated_by_split': truncated,
                        'split_ids': {name: [r[2] for r in val] for name, val in samples.items()}, 'cases': cases})
    report = {'models': results, 'dataset': DATA, 'dataset_revision': DATA_REV,
              'files_sha256': hashes, 'seed': SEED, 'quick': QUICK, 'torch': str(torch.__version__),
              'device': str(DEVICE),
              'projection': 'Una columna aleatoria y signo por parámetro, escala 1/sqrt(d); regeneración por bloques.',
              'split_policy': 'Selección por semilla; se excluyen duplicados exactos tras normalizar espacios y mayúsculas, no paráfrasis.',
              'limitations': 'Familias, tokenizadores y preentrenamiento distintos confunden la comparación de tamaño. Una semilla y un único presupuesto no garantizan monotonía ni una dimensión intrínseca universal.'}
    (OUT / 'intrinsic-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Informe:', OUT / 'intrinsic-report.json', flush=True)

if __name__ == '__main__': main()
