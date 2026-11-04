"""Aprendizaje en contexto con clases simbólicas y secuencias con ráfagas."""
import os, json, math, gc, hashlib
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

QUICK = os.getenv('ORYON_QUICK') == '1'
OUT = Path(os.getenv('ORYON_BURST_DIR', './oryon-burstiness'))
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
N_TRAIN, N_HOLD, FEATURE = (64, 64, 32) if QUICK else (512, 512, 64)
WIDTH, LAYERS, HEADS = (32, 2, 4) if QUICK else (64, 4, 4)
STEPS, BATCH, EVAL = (120, 16, 128) if QUICK else (10000, 64, 512)
INTERVAL = 30 if QUICK else 500
BURST_LEVELS = [0.0, 0.9] if QUICK else [0.0, 0.5, 0.9]
ZIPF_LEVELS = [0.0, 1.0] if QUICK else [0.0, 1.0, 2.0]
SEEDS = [1410] if QUICK else [1410, 1411]
DATA_SEED, EVAL_SEED = 1401, 1402
torch.set_num_threads(1)

def features():
    rng = np.random.default_rng(DATA_SEED)
    vectors = rng.normal(size=(N_TRAIN + N_HOLD, FEATURE)).astype(np.float32)
    vectors /= np.linalg.norm(vectors, axis=1, keepdims=True)
    labels = rng.permutation(N_TRAIN).astype(np.int64)
    return vectors, labels

def training_batch(rng, batch, burst, exponent, labels):
    probabilities = np.arange(1, N_TRAIN + 1, dtype=np.float64) ** (-exponent)
    probabilities /= probabilities.sum()
    ids = np.empty((batch, 9), dtype=np.int64)
    for i in range(batch):
        if rng.random() < burst:
            query, other = rng.choice(N_TRAIN, size=2, replace=False, p=probabilities)
            extras = rng.choice(N_TRAIN, size=2, replace=False, p=probabilities)
            context = np.array([query] * 3 + [other] * 3 + list(extras), dtype=np.int64)
            rng.shuffle(context)
            ids[i] = np.r_[context, query]
        else:
            ids[i] = rng.choice(N_TRAIN, size=9, p=probabilities)
    return ids, labels[ids[:, :8]], labels[ids[:, 8]]

def evaluation_batches(labels):
    rng = np.random.default_rng(EVAL_SEED)
    icl_ids = np.empty((EVAL, 9), dtype=np.int64)
    icl_labels = np.empty((EVAL, 8), dtype=np.int64)
    icl_targets = np.empty(EVAL, dtype=np.int64)
    iwl_ids = np.empty((EVAL, 9), dtype=np.int64)
    for i in range(EVAL):
        pair = rng.choice(np.arange(N_TRAIN, N_TRAIN + N_HOLD), 2, replace=False)
        assignment = rng.permutation(2)
        order = rng.permutation(np.repeat(np.arange(2), 4))
        q = int(rng.integers(2))
        icl_ids[i] = np.r_[pair[order], pair[q]]
        icl_labels[i] = assignment[order]
        icl_targets[i] = assignment[q]
        iwl_ids[i] = rng.choice(N_TRAIN, 9, replace=False)
    return (icl_ids, icl_labels, icl_targets), (iwl_ids, labels[iwl_ids[:, :8]], labels[iwl_ids[:, 8]])

class Transformer(nn.Module):
    def __init__(self):
        super().__init__()
        self.project = nn.Linear(FEATURE, WIDTH)
        self.label = nn.Embedding(N_TRAIN, WIDTH)
        self.position = nn.Parameter(torch.randn(17, WIDTH) * .02)
        self.body = nn.ModuleList([
            nn.TransformerEncoderLayer(WIDTH, HEADS, 4 * WIDTH, dropout=0,
                                       batch_first=True, norm_first=True)
            for _ in range(LAYERS)
        ])
        self.norm = nn.LayerNorm(WIDTH)
        self.head = nn.Linear(WIDTH, N_TRAIN)

    def forward(self, vectors, ids, labels):
        examples = self.project(vectors[ids])
        sequence = torch.empty((len(ids), 17, WIDTH), device=ids.device)
        sequence[:, 0::2] = examples
        sequence[:, 1::2] = self.label(labels)
        sequence = sequence + self.position
        mask = torch.triu(torch.ones(17, 17, device=ids.device, dtype=torch.bool), diagonal=1)
        for block in self.body:
            sequence = block(sequence, src_mask=mask)
        return self.head(self.norm(sequence[:, -1]))

@torch.inference_mode()
def measure(model, vectors, batch, two_way):
    model.eval()
    ids, labels, targets = batch
    correct = 0
    for start in range(0, len(ids), 64):
        take = slice(start, start + 64)
        x = torch.as_tensor(ids[take], device=DEVICE)
        y = torch.as_tensor(labels[take], device=DEVICE)
        target = torch.as_tensor(targets[take], device=DEVICE)
        logits = model(vectors, x, y)
        if two_way:
            logits = logits[:, :2]
        correct += int((logits.argmax(dim=-1) == target).sum().item())
    model.train()
    total = len(ids)
    p = correct / total
    z = 1.959963984540054
    den = 1 + z * z / total
    center = (p + z * z / (2 * total)) / den
    margin = z * math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / den
    return {'correct': correct, 'total': total, 'accuracy': p,
            'binomial_standard_error': math.sqrt(p * (1 - p) / total),
            'wilson_95': [max(0., center - margin), min(1., center + margin)]}

def run_one(vectors, labels, heldout, burst, exponent, seed):
    torch.manual_seed(seed)
    if DEVICE.type == 'cuda':
        torch.cuda.manual_seed_all(seed)
    rng = np.random.default_rng(seed)
    model = Transformer().to(DEVICE)
    optim = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=.01)
    data = torch.as_tensor(vectors, device=DEVICE)
    history = []
    for step in range(STEPS + 1):
        if step % INTERVAL == 0 or step == STEPS:
            icl = measure(model, data, heldout[0], True)
            iwl = measure(model, data, heldout[1], False)
            history.append({'step': step, 'icl_accuracy': icl['accuracy'], 'icl_correct': icl['correct'],
                            'icl_total': icl['total'], 'icl_se': icl['binomial_standard_error'], 'icl_wilson_95': icl['wilson_95'],
                            'iwl_accuracy': iwl['accuracy'], 'iwl_correct': iwl['correct'],
                            'iwl_total': iwl['total'], 'iwl_se': iwl['binomial_standard_error'], 'iwl_wilson_95': iwl['wilson_95']})
        if step == STEPS:
            break
        ids, support, target = training_batch(rng, BATCH, burst, exponent, labels)
        ids = torch.as_tensor(ids, device=DEVICE)
        support = torch.as_tensor(support, device=DEVICE)
        target = torch.as_tensor(target, device=DEVICE)
        optim.zero_grad(set_to_none=True)
        loss = F.cross_entropy(model(data, ids, support), target)
        if not torch.isfinite(loss):
            raise FloatingPointError('Pérdida no finita')
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.)
        optim.step()
    del model, optim, data, ids, support, target, loss
    gc.collect()
    if DEVICE.type == 'cuda':
        torch.cuda.empty_cache()
    return {'burstiness': burst, 'zipf': exponent, 'seed': seed, 'checkpoints': history}

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    vectors, labels = features()
    heldout = evaluation_batches(labels)
    assert not np.intersect1d(heldout[0][0], np.arange(N_TRAIN)).size
    assert all(row[-1] not in row[:-1] for row in heldout[1][0])
    identity = {'resume_version': 2, 'quick': QUICK, 'train_classes': N_TRAIN,
                'holdout_classes': N_HOLD, 'feature_dim': FEATURE,
                'feature_hash': hashlib.sha256(vectors.tobytes()).hexdigest(),
                'label_hash': hashlib.sha256(labels.tobytes()).hexdigest(),
                'width': WIDTH, 'layers': LAYERS, 'heads': HEADS, 'steps': STEPS,
                'batch': BATCH, 'eval': EVAL, 'interval': INTERVAL,
                'burst_levels': BURST_LEVELS, 'zipf_levels': ZIPF_LEVELS,
                'seeds': SEEDS, 'data_seed': DATA_SEED, 'eval_seed': EVAL_SEED,
                'torch_version': str(torch.__version__), 'device': str(DEVICE),
                'gpu': torch.cuda.get_device_name(DEVICE) if DEVICE.type == 'cuda' else None}
    progress_path = OUT / 'burstiness-progress.json'
    if progress_path.exists():
        progress = json.loads(progress_path.read_text(encoding='utf-8'))
        if progress.get('identity') != identity:
            raise ValueError('Datos o configuración cambiados: usa otro directorio')
        results = progress['runs']
    else:
        progress = {'identity': identity, 'runs': []}
        results = progress['runs']
    expected = [(b, z, s) for b in BURST_LEVELS for z in ZIPF_LEVELS for s in SEEDS]
    if [(r['burstiness'], r['zipf'], r['seed']) for r in results] != expected[:len(results)]:
        raise ValueError('Orden de ejecuciones incompatible con la configuración')
    for burst in BURST_LEVELS:
        for exponent in ZIPF_LEVELS:
            for seed in SEEDS:
                if len(results) > expected.index((burst, exponent, seed)):
                    continue
                row = run_one(vectors, labels, heldout, burst, exponent, seed)
                results.append(row)
                tmp = progress_path.with_suffix('.tmp')
                tmp.write_text(json.dumps(progress, ensure_ascii=False, indent=2), encoding='utf-8')
                tmp.replace(progress_path)
                print('Ráfaga', burst, 'Zipf', exponent, 'semilla', seed,
                      'último punto', row['checkpoints'][-1], flush=True)
    report = {'source': 'Ejercicio simbólico inspirado en Chan et al. (2022), no Omniglot ni reproducción de sus resultados',
              'paper': 'https://arxiv.org/abs/2205.05055',
              'quick': QUICK, 'train_classes': N_TRAIN, 'holdout_classes': N_HOLD,
              'icl_chance': .5, 'iwl_uniform_chance': 1 / N_TRAIN,
              'iwl_support_exclusion_chance': 1 / (N_TRAIN - 8),
              'feature_dim': FEATURE, 'features_sha256': hashlib.sha256(vectors.tobytes()).hexdigest(),
              'labels_sha256': hashlib.sha256(labels.tobytes()).hexdigest(),
              'data_seed': DATA_SEED, 'evaluation_seed': EVAL_SEED,
              'steps': STEPS, 'batch': BATCH, 'evaluation_episodes': EVAL,
              'model': {'width': WIDTH, 'layers': LAYERS, 'heads': HEADS, 'dropout': 0},
              'execution': {'torch_version': str(torch.__version__), 'device': str(DEVICE),
                            'gpu': torch.cuda.get_device_name(DEVICE) if DEVICE.type == 'cuda' else None,
                            'optimizer': 'AdamW', 'learning_rate': 3e-4, 'weight_decay': .01,
                            'gradient_clip_norm': 1.},
              'train': 'Ocho pares y consulta; con ráfaga hay tres apoyos de la clase de consulta y tres de otra, más dos muestras; sin ráfaga, nueve clases i.i.d. El peso de muestreo por clase sigue Zipf y la selección sin reemplazo puede modificar la frecuencia marginal de los casos con ráfaga. Etiquetas fijas por clase.',
              'icl': 'Clases retenidas, cuatro ejemplos de cada una de dos clases, etiquetas 0/1 reasignadas por episodio; argmax solo entre 0 y 1; azar 1/2.',
              'iwl': 'Nueve clases de entrenamiento distintas y uniformes, sin apoyo de la consulta; argmax sobre todas las etiquetas. Azar uniforme 1/K; un predictor que excluya las ocho etiquetas del apoyo alcanza 1/(K-8) sin identificar la clase por sus pesos.',
              'caveat': 'Los intervalos por episodio no capturan variación entre semillas. No se presupone aprendizaje ni transitoriedad.',
              'runs': results}
    (OUT / 'burstiness-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print('Informe:', OUT / 'burstiness-report.json', flush=True)

if __name__ == '__main__':
    main()
