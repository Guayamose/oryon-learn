"""GPT causal autocontenido, cabezas paralelas y autodraft greedy."""
import gc
import hashlib
import json
import math
import os
import random
import urllib.request
from pathlib import Path

import pyarrow.parquet as pq
import torch
from torch import nn
from torch.nn import functional as F

REVISION = 'f54c09fd23315a6f9c86f9dc80f725de7d8f9c64'
BASE = f'https://huggingface.co/datasets/roneneldan/TinyStories/resolve/{REVISION}/data/'
FILES = {
    'train': ('train-00000-of-00004-2d5a1467fff1081b.parquet', 248731111,
              '77cf780cebe52b6e83e3a2ac84bc56d8059363113e41d17a023f1d8b2ed0fc0b'),
    'validation': ('validation-00000-of-00001-869c898b519ad725.parquet', 9989127,
                   '33406a6206554cfc279c29c11f4df51528af487aa1a602b075566fc83c49dcab'),
}
QUICK = os.environ.get('ORYON_QUICK') == '1'
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './mtp-output'))
OUT.mkdir(parents=True, exist_ok=True)
DATA = Path(os.environ.get('ORYON_DATA_DIR', str(OUT / 'data')))
DATA.mkdir(parents=True, exist_ok=True)


def file_hash(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def parquet_file(split):
    filename, size, digest = FILES[split]
    path = DATA / filename
    if not path.exists() or path.stat().st_size != size or file_hash(path) != digest:
        tmp = path.with_suffix(path.suffix + '.part')
        print('Descargando', split, 'a', tmp, flush=True)
        urllib.request.urlretrieve(BASE + filename, tmp)
        if tmp.stat().st_size != size or file_hash(tmp) != digest:
            tmp.unlink(missing_ok=True)
            raise ValueError('Tamaño o SHA-256 del parquet incorrectos')
        tmp.replace(path)
    return path


def documents(path, limit, seen):
    """Recorre filas y descarta duplicados exactos entre particiones."""
    result = []
    for batch in pq.ParquetFile(path).iter_batches(batch_size=512, columns=['text']):
        for text in batch.column(0).to_pylist():
            if not isinstance(text, str):
                continue
            raw = text.encode('utf-8')
            digest = hashlib.sha256(raw).digest()
            if digest in seen or len(raw) < 64:
                continue
            seen.add(digest)
            result.append(raw)
            if len(result) >= limit:
                return result
    return result


def prepare():
    seen = set()
    if QUICK:
        # El fichero oficial de validación se divide solo para la prueba de flujo.
        # Ningún resultado de esa división debe llamarse validación oficial.
        pool = documents(parquet_file('validation'), 96, seen)
        train, val = pool[:64], pool[64:96]
        provenance = 'validación oficial dividida en dos para la prueba corta'
    else:
        train = documents(parquet_file('train'), 20000, seen)
        val = documents(parquet_file('validation'), 512, seen)
        provenance = 'train y validation oficiales, deduplicación exacta'
    if not train or not val:
        raise ValueError('La preparación necesita documentos en ambas particiones')
    return train, val, provenance


class Block(nn.Module):
    def __init__(self, width, heads):
        super().__init__()
        self.norm1 = nn.LayerNorm(width)
        self.attn = nn.MultiheadAttention(width, heads, batch_first=True, dropout=0.0)
        self.norm2 = nn.LayerNorm(width)
        self.mlp = nn.Sequential(nn.Linear(width, 4 * width), nn.GELU(), nn.Linear(4 * width, width))

    def forward(self, x):
        n = x.shape[1]
        mask = torch.ones(n, n, dtype=torch.bool, device=x.device).triu(1)
        a = self.norm1(x)
        x = x + self.attn(a, a, a, attn_mask=mask, need_weights=False)[0]
        return x + self.mlp(self.norm2(x))


class ByteGPT(nn.Module):
    def __init__(self, context, width, layers, heads, horizons):
        super().__init__()
        self.context = context
        self.tokens = nn.Embedding(256, width)
        self.positions = nn.Embedding(context, width)
        self.blocks = nn.ModuleList(Block(width, heads) for _ in range(layers))
        self.norm = nn.LayerNorm(width)
        self.apply(self.initialize)
        self.aux = nn.ModuleList(nn.Linear(width, 256, bias=False) for _ in range(horizons - 1))
        self.aux.apply(self.initialize)

    @staticmethod
    def initialize(module):
        if isinstance(module, (nn.Linear, nn.Embedding)):
            nn.init.normal_(module.weight, mean=0.0, std=0.02)
            if isinstance(module, nn.Linear) and module.bias is not None:
                nn.init.zeros_(module.bias)

    def forward(self, tokens):
        n = tokens.shape[1]
        if not 0 < n <= self.context:
            raise ValueError('Longitud fuera del contexto')
        x = self.tokens(tokens) + self.positions(torch.arange(n, device=tokens.device))
        for block in self.blocks:
            x = block(x)
        x = self.norm(x)
        return [F.linear(x, self.tokens.weight)] + [head(x) for head in self.aux]


def batches(docs, count, context, horizon, seed, device):
    generator = random.Random(seed)
    eligible = [doc for doc in docs if len(doc) >= context + horizon]
    if not eligible:
        raise ValueError('No hay documentos suficientes para la ventana elegida')
    while True:
        samples = []
        for _ in range(count):
            doc = generator.choice(eligible)
            start = generator.randrange(len(doc) - context - horizon + 1)
            samples.append(list(doc[start:start + context + horizon]))
        yield torch.tensor(samples, dtype=torch.long, device=device)


def loss_by_head(model, batch, horizon):
    n = model.context
    logits = model(batch[:, :n])
    return [F.cross_entropy(logits[k - 1].reshape(-1, 256), batch[:, k:k + n].reshape(-1))
            for k in range(1, horizon + 1)]


@torch.inference_mode()
def evaluate(model, docs, horizon, device, count):
    model.eval()
    # Compartimos los mismos comienzos de ventana para ambas variantes.
    generator = batches(docs, 2, model.context, 3, 5005, device)
    values = [float(loss_by_head(model, next(generator), horizon)[0]) for _ in range(count)]
    return sum(values) / len(values)


@torch.inference_mode()
def greedy(model, prefix, length, device):
    generated = list(prefix)
    for _ in range(length):
        x = torch.tensor([generated[-model.context:]], dtype=torch.long, device=device)
        generated.append(int(model(x)[0][0, -1].argmax()))
    return generated


@torch.inference_mode()
def autodraft(model, prefix, length, device):
    """Verifica cada propuesta frente a la cabeza principal, sin suponer speedup."""
    generated = list(prefix)
    proposed = accepted = aux_proposed = aux_accepted = 0
    while len(generated) < len(prefix) + length:
        x = torch.tensor([generated[-model.context:]], dtype=torch.long, device=device)
        guesses = [int(logits[0, -1].argmax()) for logits in model(x)]
        for index, guess in enumerate(guesses):
            if len(generated) >= len(prefix) + length:
                break
            x = torch.tensor([generated[-model.context:]], dtype=torch.long, device=device)
            actual = int(model(x)[0][0, -1].argmax())
            proposed += 1
            if index > 0:
                aux_proposed += 1
            if guess != actual:
                generated.append(actual)
                break
            accepted += 1
            if index > 0:
                aux_accepted += 1
            generated.append(guess)
    return generated, accepted, proposed, aux_accepted, aux_proposed


torch.set_num_threads(1)
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
train, validation, provenance = prepare()
context, width, layers, attention_heads = (32, 48, 2, 4) if QUICK else (128, 192, 4, 6)
steps = int(os.environ.get('ORYON_MTP_STEPS', '4' if QUICK else '1000'))
if steps < 1:
    raise ValueError('ORYON_MTP_STEPS debe ser positivo')
batch_size = 2 if QUICK else 12
evaluation_batches = 3 if QUICK else 64
results = []
initial_trunk_hash = None
for horizon in (1, 3):
    torch.manual_seed(2005)
    if device.type == 'cuda':
        torch.cuda.manual_seed_all(2005)
    model = ByteGPT(context, width, layers, attention_heads, horizon).to(device)
    initial = hashlib.sha256()
    for name, value in model.state_dict().items():
        if not name.startswith('aux.'):
            initial.update(value.detach().cpu().contiguous().numpy().tobytes())
    if initial_trunk_hash is None:
        initial_trunk_hash = initial.hexdigest()
    else:
        assert initial.hexdigest() == initial_trunk_hash, 'Los troncos iniciales no coinciden'
    # Las ventanas de las dos variantes proceden del mismo flujo y tienen la
    # longitud de la variante de tres horizontes para mantenerlas idénticas.
    generator = batches(train, batch_size, context, 3, 5004, device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4)
    model.train()
    for step in range(steps):
        batch = next(generator)
        optimizer.zero_grad(set_to_none=True)
        losses = loss_by_head(model, batch, horizon)
        loss = torch.stack(losses).mean()
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
    val_loss = evaluate(model, validation, horizon, device, evaluation_batches)
    record = {'horizons': horizon, 'steps': steps, 'heldout_next_byte_nll': val_loss}
    if horizon > 1:
        prefix = list(validation[0][:min(16, context)])
        expected = greedy(model, prefix, 12, device)
        actual, accepted, proposed, aux_accepted, aux_proposed = autodraft(model, prefix, 12, device)
        assert actual == expected
        record.update({'accepted': accepted, 'proposed': proposed,
                       'acceptance': accepted / proposed if proposed else None,
                       'aux_accepted': aux_accepted, 'aux_proposed': aux_proposed,
                       'aux_acceptance': aux_accepted / aux_proposed if aux_proposed else None,
                       'greedy_equal': actual == expected})
    print('Horizontes:', horizon, '| pasos:', steps, '| NLL retenida:', round(val_loss, 6),
          '| autodraft:', {k: record[k] for k in ('accepted', 'proposed', 'aux_accepted', 'aux_proposed', 'greedy_equal') if k in record}, flush=True)
    results.append(record)
    del loss, losses, batch, optimizer, model
    gc.collect()
    if device.type == 'cuda':
        torch.cuda.empty_cache()

report = {'revision': REVISION, 'quick': QUICK, 'provenance': provenance, 'seed': 2005,
          'initial_trunk_sha256': initial_trunk_hash,
          'train_documents': len(train), 'validation_documents': len(validation),
          'context': context, 'width': width, 'layers': layers, 'attention_heads': attention_heads,
          'batch_size': batch_size, 'results': results}
(OUT / 'mtp-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print('Informe:', OUT / 'mtp-report.json', flush=True)
