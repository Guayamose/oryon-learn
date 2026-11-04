"""Ablación pareada de calidad con el tokenizer y la arquitectura de m20-l07."""
import os, json, math, hashlib, gc
from pathlib import Path
from contextlib import nullcontext
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

QUICK = os.getenv('ORYON_QUICK', '0') == '1'
ROOT = Path(os.getenv('ORYON_CORPUS_DIR', './oryon-web-data'))
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
SEEDS = (2009, 2010) if QUICK else (2009, 2010, 2011)
CONTEXT, WIDTH, LAYERS, HEADS, FF = (32, 64, 2, 4, 192) if QUICK else (128, 384, 8, 6, 1024)
STEPS = int(os.getenv('ORYON_ABLATION_STEPS', '6' if QUICK else '20000'))
BATCH, ACCUM = (2, 1) if QUICK else (2, 4)
CUTOFF = float(os.getenv('ORYON_ABLATION_CUTOFF', '0.5'))

class RMSNorm(nn.Module):
    def __init__(self, width):
        super().__init__(); self.weight = nn.Parameter(torch.ones(width))
    def forward(self, x): return F.rms_norm(x, (x.shape[-1],), self.weight, 1e-5)

def rotary(x):
    _, _, length, dim = x.shape
    frequencies = 1.0 / (10000.0 ** (torch.arange(0, dim, 2, device=x.device, dtype=torch.float32) / dim))
    angles = torch.arange(length, device=x.device, dtype=torch.float32)[:, None] * frequencies[None, :]
    c, s = angles.cos()[None, None, :, :], angles.sin()[None, None, :, :]
    even, odd = x[..., 0::2].float(), x[..., 1::2].float()
    return torch.stack((even*c-odd*s, even*s+odd*c), dim=-1).flatten(-2).to(x.dtype)

class Block(nn.Module):
    def __init__(self, width, heads, ff):
        super().__init__(); self.heads = heads
        self.norm1, self.norm2 = RMSNorm(width), RMSNorm(width)
        self.qkv = nn.Linear(width, 3*width, bias=False); self.proj = nn.Linear(width, width, bias=False)
        self.up = nn.Linear(width, ff, bias=False); self.gate = nn.Linear(width, ff, bias=False)
        self.down = nn.Linear(ff, width, bias=False)
    def forward(self, x):
        b, t, d = x.shape; q, k, v = self.qkv(self.norm1(x)).chunk(3, dim=-1)
        def split(z): return z.reshape(b, t, self.heads, d//self.heads).transpose(1, 2)
        q, k, v = rotary(split(q)), rotary(split(k)), split(v)
        a = F.scaled_dot_product_attention(q, k, v, is_causal=True)
        x = x + self.proj(a.transpose(1, 2).contiguous().reshape(b, t, d)); h = self.norm2(x)
        return x + self.down(F.silu(self.gate(h))*self.up(h))

class MiniLlama(nn.Module):
    def __init__(self, vocab, width, layers, heads, ff):
        super().__init__(); self.embedding = nn.Embedding(vocab, width)
        self.blocks = nn.ModuleList(Block(width, heads, ff) for _ in range(layers)); self.norm = RMSNorm(width)
        self.apply(self.initialize)
    @staticmethod
    def initialize(m):
        if isinstance(m, (nn.Linear, nn.Embedding)): nn.init.normal_(m.weight, mean=0.0, std=0.02)
    def forward(self, ids):
        x = self.embedding(ids)
        for block in self.blocks: x = block(x)
        return F.linear(self.norm(x), self.embedding.weight)

def model_hash(model):
    h = hashlib.sha256()
    for value in model.state_dict().values(): h.update(value.detach().cpu().numpy().tobytes())
    return h.hexdigest()

def learning_rate(step, total, warmup, decay, peak=3e-4, floor=0.1):
    if step < warmup: return peak*(step+1)/warmup
    if step < total-decay: return peak
    return peak*(floor+(1-floor)*(1-min(1., (step-(total-decay)+1)/decay)))

def arc_examples():
    sample = os.getenv('ORYON_ARC_SAMPLE')
    if sample:
        path = Path(sample); data = json.loads(path.read_text(encoding='utf-8'))
        return data['rows'][:4 if QUICK else 100], {'source': data.get('source'), 'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}
    from datasets import load_dataset
    revision = '210d026faf9955653af8916fad021475a3f00453'
    dataset = load_dataset('allenai/ai2_arc', 'ARC-Easy', split='validation', revision=revision, streaming=True)
    rows = []
    for row in dataset:
        rows.append(row)
        if len(rows) >= (4 if QUICK else 100): break
    return rows, {'dataset':'allenai/ai2_arc', 'config':'ARC-Easy', 'split':'validation', 'revision':revision}

@torch.inference_mode()
def arc_score(model, tokenizer, eot, rows):
    items = []
    for row in rows:
        prompt = 'Question: '+row['question']+'\nAnswer:'
        options = [' '+choice for choice in row['choices']['text']]
        prefix = tokenizer.encode(prompt, add_special_tokens=False).ids
        targets = []
        for option in options:
            whole = tokenizer.encode(prompt+option, add_special_tokens=False).ids
            if whole[:len(prefix)] != prefix or len(whole) == len(prefix): break
            targets.append(whole[len(prefix):])
        if len(targets) != len(options) or max(map(len, targets)) >= CONTEXT:
            items.append({'id':row['id'], 'status':'frontera ambigua o continuación demasiado larga'}); continue
        prefix = (prefix or [eot])[-(CONTEXT-max(map(len, targets))):]
        scores = []
        for target in targets:
            x = torch.tensor([[*prefix, *target[:-1]]], dtype=torch.long, device=DEVICE)
            logits = F.log_softmax(model(x).float()[0], dim=-1)
            pos = torch.arange(len(prefix)-1, len(prefix)-1+len(target), device=DEVICE)
            ids = torch.tensor(target, dtype=torch.long, device=DEVICE)
            scores.append(float(logits[pos,ids].sum())/len(target))
        chosen = int(np.argmax(scores)); answer = row['choices']['label'].index(row['answerKey'])
        items.append({'id':row['id'], 'status':'evaluado', 'scores_mean_nats':scores, 'chosen':chosen, 'answer':answer, 'correct':chosen==answer})
    return {'items':items, 'n':sum(x['status']=='evaluado' for x in items), 'correct':sum(x.get('correct',False) for x in items), 'rule':'log-verosimilitud media por token, frontera conjunta y prefijo común como en m20-l08'}

@torch.inference_mode()
def window_score(model, tokenizer, text, eot):
    encoded = tokenizer.encode(text, add_special_tokens=False).ids
    if tokenizer.decode(encoded, skip_special_tokens=False) != text: raise ValueError('El tokenizador no reconstruye el texto evaluado')
    ids = [eot] + encoded
    total, seen, next_target = 0., [], 1
    while next_target < len(ids):
        end = min(len(ids), next_target + CONTEXT//2); start = max(0, end-CONTEXT)
        x = torch.tensor([ids[start:end-1]], device=DEVICE)
        positions = torch.arange(next_target-start-1, end-start-1, device=DEVICE)
        target = torch.tensor(ids[next_target:end], device=DEVICE)
        total += float(F.cross_entropy(model(x).float()[0, positions], target, reduction='sum'))
        seen.extend(range(next_target, end)); next_target = end
    assert seen == list(range(1, len(ids)))
    return total, len(seen), len(text.encode('utf-8'))

def main():
    report = json.loads((ROOT/'records-quality.json').read_text(encoding='utf-8'))
    texts = {x['id']: x['text'] for x in (json.loads(line) for line in (ROOT/'corpus-redacted.jsonl').read_text(encoding='utf-8').splitlines())}
    arc, arc_source = arc_examples()
    records = [r for r in report['records'] if r['duplicate_of'] is None]
    train = [r for r in records if r['split'] == 'train']
    filtered = [r for r in train if r.get('quality_score') is not None and r['quality_score'] >= CUTOFF]
    redacted_partitions = {}
    for row in records:
        digest = hashlib.sha256(texts[row['id']].encode('utf-8')).hexdigest()
        previous = redacted_partitions.setdefault(digest,row['split'])
        if previous != row['split']: raise ValueError('Texto redactado idéntico entre particiones')
    tokenizer = Tokenizer(models.BPE()); tokenizer.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False); tokenizer.decoder = decoders.ByteLevel()
    trainer = trainers.BpeTrainer(vocab_size=2048 if QUICK else 16000, min_frequency=2, initial_alphabet=pre_tokenizers.ByteLevel.alphabet(), show_progress=False)
    tokenizer.train_from_iterator((texts[r['id']] for r in train), trainer=trainer)
    tokenizer_path = ROOT/'ablation-tokenizer.json'; tokenizer.save(str(tokenizer_path))
    eot = tokenizer.get_vocab_size(with_added_tokens=True); vocab = eot+1
    heldout = {}
    for split in ('validation', 'test'):
        rows = [r for r in records if r['split'] == split]
        heldout[split+'_all'] = rows[:3 if QUICK else 20]
        heldout[split+'_retained'] = [r for r in rows if r.get('quality_score') is not None and r['quality_score'] >= CUTOFF][:3 if QUICK else 20]
        heldout[split+'_excluded'] = [r for r in rows if r.get('quality_score') is not None and r['quality_score'] < CUTOFF][:3 if QUICK else 20]
    if not filtered or not heldout['validation_all'] or not heldout['test_all']: raise ValueError('Faltan documentos de train, validation o test')
    def stream(rows):
        result = []
        for row in rows: result.extend(tokenizer.encode(texts[row['id']], add_special_tokens=False).ids + [eot])
        return np.asarray(result, dtype=np.int64)
    streams = {'sin_filtro': stream(train), 'filtrado': stream(filtered)}
    if any(len(s) <= CONTEXT for s in streams.values()): raise ValueError('Corpus demasiado corto')
    eval_text = {split: [(r['id'], texts[r['id']][:300 if QUICK else 2000]) for r in rows] for split, rows in heldout.items()}
    outcomes = []; hashes = {}
    for seed in SEEDS:
        for condition in ('sin_filtro', 'filtrado'):
            torch.manual_seed(seed); model = MiniLlama(vocab, WIDTH, LAYERS, HEADS, FF).to(DEVICE)
            initial = model_hash(model); hashes.setdefault(seed, initial)
            if initial != hashes[seed]: raise AssertionError('Inicializaciones distintas')
            optim = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=0.1)
            rng = np.random.default_rng(seed); values = streams[condition]; model.train(); loss_value = None
            warmup = min(2 if QUICK else 200, max(1, STEPS//4)); decay = min(2 if QUICK else 3000, max(1, STEPS//5))
            if warmup+decay > STEPS: raise ValueError('No caben calentamiento y enfriamiento')
            for step in range(STEPS):
                for group in optim.param_groups: group['lr'] = learning_rate(step, STEPS, warmup, decay)
                optim.zero_grad(set_to_none=True)
                for _ in range(ACCUM):
                    starts = rng.integers(0, len(values)-CONTEXT, size=BATCH)
                    batch = np.stack([values[i:i+CONTEXT+1] for i in starts]); x = torch.as_tensor(batch[:, :-1], device=DEVICE); y = torch.as_tensor(batch[:, 1:], device=DEVICE)
                    with (torch.autocast('cuda', dtype=torch.bfloat16) if DEVICE.type == 'cuda' and torch.cuda.is_bf16_supported() else nullcontext()):
                        logits = model(x).float(); ce = F.cross_entropy(logits.reshape(-1, vocab), y.reshape(-1))
                        loss = (ce+1e-5*torch.logsumexp(logits, dim=-1).square().mean()) / ACCUM
                    if not torch.isfinite(loss): raise FloatingPointError('Pérdida no finita')
                    loss.backward(); loss_value = float(ce.detach())
                torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0); optim.step()
            model.eval(); metrics = {}
            for split, examples in eval_text.items():
                counts = [window_score(model, tokenizer, text, eot) for _, text in examples if text]
                if not counts:
                    metrics[split] = None; continue
                nll = sum(a for a, _, _ in counts); ntokens = sum(b for _, b, _ in counts); nbytes = sum(c for _, _, c in counts)
                metrics[split] = {'nll_nats': nll, 'tokens': ntokens, 'bytes': nbytes,
                    'ppl': math.exp(nll/ntokens), 'bits_per_byte': nll/(math.log(2)*nbytes)}
            outcomes.append({'seed': seed, 'condition': condition, 'initial_sha256': initial, 'train_loss_last_nats': loss_value,
                'evaluation': metrics, 'arc_easy': arc_score(model, tokenizer, eot, arc),
                'train_tokens_seen': STEPS*BATCH*ACCUM*CONTEXT, 'parameters': sum(p.numel() for p in model.parameters())})
            print(condition, seed, 'bpb test completo', metrics['test_all']['bits_per_byte'], flush=True)
            del model, optim; gc.collect()
            if DEVICE.type == 'cuda': torch.cuda.empty_cache()
    output = {'description': 'mismos datos redactados y deduplicados, tokenizador, pasos y test; sin_filtro significa sin filtro adicional del clasificador',
        'quality_cutoff_fixed': CUTOFF, 'validation_selected_cutoff': report['quality_experiment'].get('selected_threshold'),
        'train_documents': len(train), 'filtered_documents': len(filtered),
        'train_ids_sha256': {name: hashlib.sha256(json.dumps([r['id'] for r in rows]).encode('utf-8')).hexdigest() for name, rows in [('sin_filtro', train), ('filtrado', filtered)]},
        'evaluation_sets': {split: {'ids': [i for i, _ in examples], 'documents': len(examples),
            'sha256': hashlib.sha256(json.dumps(examples, ensure_ascii=False).encode('utf-8')).hexdigest()} for split, examples in eval_text.items()},
        'evaluation_max_characters': 300 if QUICK else 2000, 'stream_tokens': {k:len(v) for k,v in streams.items()},
        'tokenizer_sha256': hashlib.sha256(tokenizer_path.read_bytes()).hexdigest(), 'tokenizer_training':'BPE ByteLevel como m20-l07, ajustado solo a documentos train sin filtrar; EOT reservado tras el vocabulario',
        'source_sha256': hashlib.sha256((ROOT/'records-quality.json').read_bytes()).hexdigest(),
        'arc_source':arc_source, 'config': {'context': CONTEXT, 'width': WIDTH, 'layers': LAYERS, 'heads': HEADS, 'ff': FF, 'batch': BATCH, 'accum': ACCUM, 'steps': STEPS, 'quick': QUICK, 'z_loss_coefficient':1e-5, 'schedule':'WSD'}, 'outcomes': outcomes}
    (ROOT/'ablation.json').write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Resultado:', ROOT/'ablation.json', flush=True)

if __name__ == '__main__': main()
