"""Comparación controlada de atención causal y bidireccional desde cero."""
import gc
import hashlib
import json
import math
import os
import platform
import random
from importlib.metadata import version
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import torch
import torch.nn as nn
import torch.nn.functional as F
from huggingface_hub import hf_hub_download
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from tokenizers import Tokenizer, decoders, models, pre_tokenizers, trainers

SEED = 2006
QUICK = os.environ.get('ORYON_QUICK') == '1'
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './bert-gpt-output'))
OUT.mkdir(parents=True, exist_ok=True)
WIKI_REV = 'b08601e04326c79dfdd32d625aee71d232d685c3'
SST_REV = '8a5c65785cdc5a2668e3dc7369986b0a4d50b5c5'
STEPS = int(os.environ.get('ORYON_STEPS', '160' if QUICK else '2000'))
BATCH = 16
T = 64 if QUICK else 96
D = 96 if QUICK else 256
LAYERS = 3 if QUICK else 6
HEADS = 4 if QUICK else 8
VOCAB_REQUEST = 2048 if QUICK else 8192
N_WIKI = 4000 if QUICK else 30000
N_PROBE_TRAIN = 256 if QUICK else 5000
N_PROBE_EVAL = 256 if QUICK else 872
N_PLL = 8 if QUICK else 40
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
torch.set_num_threads(1)
torch.manual_seed(SEED)
np.random.seed(SEED)
random.seed(SEED)

def download(repo, revision, filename):
    path = hf_hub_download(repo, filename, revision=revision, repo_type='dataset')
    with open(path, 'rb') as f:
        digest = hashlib.file_digest(f, 'sha256').hexdigest()
    return path, {'repo':repo, 'revision':revision, 'file':filename, 'sha256':digest}

wiki_train_path, wiki_train_source = download('Salesforce/wikitext', WIKI_REV, 'wikitext-2-raw-v1/train-00000-of-00001.parquet')
wiki_val_path, wiki_val_source = download('Salesforce/wikitext', WIKI_REV, 'wikitext-2-raw-v1/validation-00000-of-00001.parquet')
sst_train_path, sst_train_source = download('stanfordnlp/sst2', SST_REV, 'default/sst2-train.parquet')
sst_val_path, sst_val_source = download('stanfordnlp/sst2', SST_REV, 'default/sst2-validation.parquet')
wiki_train = [s for s in pq.read_table(wiki_train_path, columns=['text']).column('text').to_pylist() if len(s.strip()) >= 20][:N_WIKI]
wiki_train_set = set(wiki_train)
wiki_val_candidates = [s for s in pq.read_table(wiki_val_path, columns=['text']).column('text').to_pylist() if len(s.strip()) >= 20]
wiki_val_duplicates = sum(s in wiki_train_set for s in wiki_val_candidates)
wiki_val = [s for s in wiki_val_candidates if s not in wiki_train_set][:N_PLL]
train_rows = pq.read_table(sst_train_path, columns=['sentence','label','idx']).to_pylist()
val_rows = pq.read_table(sst_val_path, columns=['sentence','label','idx']).to_pylist()
random.Random(SEED).shuffle(train_rows)
random.Random(SEED + 1).shuffle(val_rows)
train_rows, val_rows = train_rows[:N_PROBE_TRAIN], val_rows[:N_PROBE_EVAL]
assert len(wiki_train) and len(wiki_val) and {r['label'] for r in train_rows} == {0,1}
print('WikiText train/validación:',len(wiki_train),len(wiki_val),
      'SST-2 sonda train/validación:',len(train_rows),len(val_rows),flush=True)
print('Líneas de validación idénticas a train descartadas:',wiki_val_duplicates,flush=True)
for source in (wiki_train_source,wiki_val_source,sst_train_source,sst_val_source):
    print('  fuente:',source['repo'],source['file'],'revisión:',source['revision'],'SHA-256:',source['sha256'],flush=True)

special = ['[PAD]','[UNK]','[BOS]','[EOS]','[MASK]']
tokenizer = Tokenizer(models.BPE(unk_token='[UNK]'))
tokenizer.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
tokenizer.decoder = decoders.ByteLevel()
trainer = trainers.BpeTrainer(vocab_size=VOCAB_REQUEST, min_frequency=2,
    special_tokens=special, initial_alphabet=pre_tokenizers.ByteLevel.alphabet(), show_progress=False)
tokenizer.train_from_iterator(wiki_train, trainer)
tokenizer.enable_truncation(max_length=T-2)
tokenizer.save(str(OUT/'tokenizer.json'))
tokenizer_sha256 = hashlib.sha256((OUT/'tokenizer.json').read_bytes()).hexdigest()
print('Tokenizador entrenado con WikiText train, SHA-256:', tokenizer_sha256, flush=True)
pad, unk, bos, eos, mask = [tokenizer.token_to_id(x) for x in special]
V = tokenizer.get_vocab_size()
assert V >= 261 and len({pad,unk,bos,eos,mask}) == 5

def encode(text):
    ids = [bos] + tokenizer.encode(text).ids + [eos]
    assert 2 <= len(ids) <= T
    return ids + [pad]*(T-len(ids))

train_tokens = torch.tensor([encode(s) for s in wiki_train], dtype=torch.long)
val_tokens = torch.tensor([encode(s) for s in wiki_val], dtype=torch.long)
probe_train = torch.tensor([encode(r['sentence']) for r in train_rows], dtype=torch.long)
probe_val = torch.tensor([encode(r['sentence']) for r in val_rows], dtype=torch.long)
y_train = np.array([r['label'] for r in train_rows], dtype=np.int64)
y_val = np.array([r['label'] for r in val_rows], dtype=np.int64)
majority = int(np.bincount(y_train, minlength=2).argmax())
majority_accuracy = float(np.mean(y_val == majority))

class MiniTransformer(nn.Module):
    def __init__(self, causal):
        super().__init__()
        self.causal = causal
        self.word = nn.Embedding(V,D)
        self.pos = nn.Embedding(T,D)
        self.blocks = nn.ModuleList([nn.TransformerEncoderLayer(D,HEADS,4*D,dropout=0.0,
            activation='gelu',batch_first=True,norm_first=True) for _ in range(LAYERS)])
        self.norm = nn.LayerNorm(D)
        self.apply(self.initialize)

    @staticmethod
    def initialize(module):
        if isinstance(module, (nn.Linear, nn.Embedding)):
            nn.init.normal_(module.weight, mean=0., std=0.02)
            if isinstance(module, nn.Linear) and module.bias is not None:
                nn.init.zeros_(module.bias)

    def forward(self, x, return_hidden=False):
        length = x.shape[1]
        h = self.word(x) + self.pos(torch.arange(length,device=x.device))[None,:,:]
        layers = [h]
        causal_mask = torch.ones((length,length),device=x.device,dtype=torch.bool).triu(1) if self.causal else None
        key_padding = x.eq(pad)
        for block in self.blocks:
            h = block(h, src_mask=causal_mask, src_key_padding_mask=key_padding)
            layers.append(h)
        logits = F.linear(self.norm(h),self.word.weight)
        return (logits, layers) if return_hidden else logits

def mlm_batch(x):
    eligible = x.ne(pad) & x.ne(bos) & x.ne(eos)
    chosen = (torch.rand(x.shape,device=x.device) < 0.15) & eligible
    # Si un lote entero no tiene destinos elegibles, no hay media definida.
    if not chosen.any():
        raise ValueError('Lote MLM sin destinos seleccionados; aumenta el tamaño o el texto')
    choice = torch.rand(x.shape,device=x.device)
    corrupted = x.clone()
    corrupted[chosen & (choice < .8)] = mask
    replaced = chosen & (choice >= .8) & (choice < .9)
    random_ids = torch.randint(5,V,x.shape,device=x.device)
    corrupted[replaced] = random_ids[replaced]
    labels = x.masked_fill(~chosen,-100)
    return corrupted, labels, int(chosen.sum())

def make_features(model, tokens):
    all_layers = [[] for _ in range(LAYERS+1)]
    with torch.inference_mode():
        for first in range(0,len(tokens),BATCH):
            x = tokens[first:first+BATCH].to(DEVICE)
            _, hidden = model(x,return_hidden=True)
            selected = x.ne(pad) & x.ne(bos) & x.ne(eos)
            denominator = selected.sum(dim=1,keepdim=True).clamp_min(1)
            for i,h in enumerate(hidden):
                pooled = (h * selected[:,:,None]).sum(dim=1) / denominator
                all_layers[i].append(pooled.cpu().numpy())
    return [np.concatenate(parts) for parts in all_layers]

def probes(model):
    x_train = make_features(model, probe_train)
    x_val = make_features(model, probe_val)
    results=[]
    for layer, (a,b) in enumerate(zip(x_train,x_val)):
        probe = make_pipeline(StandardScaler(),LogisticRegression(max_iter=300,random_state=SEED))
        probe.fit(a,y_train)
        predicted = probe.predict(b)
        results.append({'layer':layer, 'correct':int((predicted==y_val).sum()),
            'total':len(y_val), 'accuracy':float(np.mean(predicted==y_val))})
    return results

def evaluate(model, causal):
    total_loss = 0.
    n = 0
    with torch.inference_mode():
        for row in val_tokens:
            # Solo piezas de contenido, sin BOS/EOS. PLL no es una probabilidad conjunta.
            end = int((row != pad).sum()) - 1
            if end <= 1: continue
            if causal:
                x = row[None,:end].to(DEVICE)
                target = row[1:end].to(DEVICE)
                logits = model(x)[0,:end-1]
                total_loss += float(F.cross_entropy(logits,target,reduction='sum'))
                n += len(target)
            else:
                for first in range(1,end,8):
                    positions = list(range(first,min(first+8,end)))
                    batch = row[None,:end+1].repeat(len(positions),1).to(DEVICE)
                    target = batch[torch.arange(len(positions),device=DEVICE),positions].clone()
                    batch[torch.arange(len(positions),device=DEVICE),positions] = mask
                    logits = model(batch)[torch.arange(len(positions),device=DEVICE),positions]
                    total_loss += float(F.cross_entropy(logits,target,reduction='sum'))
                    n += len(positions)
    assert n > 0
    return {'documents':len(val_tokens), 'tokens':n, 'negative_sum_nats':total_loss,
            'mean_negative_nats_per_token':total_loss/n,
            'kind':'NLL causal' if causal else 'pseudo-NLL con una máscara a la vez'}

def sample(model, causal):
    prompt = 'The movie'
    prefix = [bos] + tokenizer.encode(prompt).ids
    requested = 8
    if len(prefix) + requested > T: raise ValueError('Prefijo demasiado largo')
    with torch.inference_mode():
        if causal:
            sequence = prefix[:]
            for _ in range(requested):
                x = torch.tensor([sequence],device=DEVICE)
                new_id = int(model(x)[0,-1].argmax())
                sequence.append(new_id)
                if new_id == eos: break
            continuation = sequence[len(prefix):]
            method = 'continuación greedy, hasta ocho tokens'
        else:
            x = torch.tensor([prefix + [mask]*requested],device=DEVICE)
            predictions = model(x)[0,len(prefix):].argmax(dim=-1).tolist()
            continuation = [int(i) for i in predictions]
            method = 'relleno simultáneo de ocho máscaras, longitud fijada externamente'
    return {'prompt':prompt, 'method':method, 'token_ids':continuation,
            'text':tokenizer.decode(continuation,skip_special_tokens=False)}

results = []
for causal, name in [(False,'mini BERT (MLM)'),(True,'mini GPT (causal)')]:
    torch.manual_seed(SEED)
    if DEVICE.type == 'cuda': torch.cuda.manual_seed_all(SEED)
    model = MiniTransformer(causal).to(DEVICE)
    parameter_count = sum(p.numel() for p in model.parameters())
    init_hash = hashlib.sha256(b''.join(p.detach().cpu().numpy().tobytes() for p in model.parameters())).hexdigest()
    optim = torch.optim.AdamW(model.parameters(), lr=3e-4)
    sequence_rng = np.random.default_rng(SEED)
    supervised = 0
    valid = 0
    loss_first = loss_last = None
    model.train()
    for step in range(STEPS):
        chosen = sequence_rng.integers(0,len(train_tokens),size=BATCH)
        x = train_tokens[chosen].to(DEVICE)
        valid += int((x.ne(pad)&x.ne(bos)&x.ne(eos)).sum())
        optim.zero_grad(set_to_none=True)
        if causal:
            logits = model(x)
            labels = x[:,1:].masked_fill(x[:,1:].eq(pad),-100)
            loss = F.cross_entropy(logits[:,:-1].reshape(-1,V),labels.reshape(-1),ignore_index=-100)
            supervised += int(labels.ne(-100).sum())
        else:
            corrupted, labels, n = mlm_batch(x)
            logits = model(corrupted)
            loss = F.cross_entropy(logits.reshape(-1,V),labels.reshape(-1),ignore_index=-100)
            supervised += n
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(),1.)
        optim.step()
        if step == 0: loss_first = float(loss.detach())
        if step == STEPS-1: loss_last = float(loss.detach())
        if (step+1) % 50 == 0 or step+1 == STEPS:
            print(name,'paso',step+1,'loss',float(loss.detach()),'supervisados',supervised,flush=True)
    model.eval()
    del optim, loss, logits, x, labels
    if not causal: del corrupted
    score = evaluate(model,causal)
    classifications = probes(model)
    generated = sample(model,causal)
    torch.save(model.state_dict(),OUT/('gpt.pt' if causal else 'bert.pt'))
    result = {'name':name, 'causal':causal, 'parameters':parameter_count, 'initial_state_sha256':init_hash,
              'steps':STEPS, 'valid_content_positions_seen':valid, 'supervised_positions':supervised,
              'first_batch_loss':loss_first, 'last_batch_loss':loss_last,
              'score':score, 'probes':classifications, 'sample':generated}
    print(name,'parámetros',parameter_count,'contenido',valid,'supervisados',supervised,flush=True)
    print('  SHA-256 del estado inicial:',init_hash,flush=True)
    print(' ',score,'sondas:',[(p['layer'],p['correct'],p['total']) for p in classifications],flush=True)
    print(' ',generated,flush=True)
    results.append(result)
    del model
    gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
assert results[0]['parameters'] == results[1]['parameters']
assert results[0]['initial_state_sha256'] == results[1]['initial_state_sha256']
assert results[0]['valid_content_positions_seen'] == results[1]['valid_content_positions_seen']
# Aproximación densa: multiplicación+suma = 2 FLOPs; 24Td² por bloque
# para QKV, salida y MLP 4d; 4T²d para productos de atención; 2TdV para logits.
# Tres veces el forward aproxima forward+backward y omite softmax, normas,
# enmascarado, optimizador y diferencias del kernel causal.
estimated_forward = BATCH * (LAYERS*(24*T*D*D + 4*T*T*D) + 2*T*D*V)
estimated_train = 3 * estimated_forward * STEPS
report = {'seed':SEED,'quick':QUICK,'device':str(DEVICE),'python':platform.python_version(),
          'torch':version('torch'),'tokenizers':version('tokenizers'),'sklearn':version('scikit-learn'),
          'sources':{'wiki_train':wiki_train_source,'wiki_validation':wiki_val_source,
                     'sst_train':sst_train_source,'sst_validation':sst_val_source},
          'settings':{'steps':STEPS,'batch':BATCH,'length':T,'width':D,'layers':LAYERS,'heads':HEADS,
              'vocab_requested':VOCAB_REQUEST,'vocab_actual':V,'wiki_train_lines':len(wiki_train),
              'tokenizer_sha256':tokenizer_sha256,
              'wiki_validation_lines':len(wiki_val),'wiki_validation_duplicates_excluded':wiki_val_duplicates,
              'sst_train_n':len(train_rows),'sst_validation_n':len(val_rows),
              'sst_train_row_ids':[r['idx'] for r in train_rows],'sst_validation_row_ids':[r['idx'] for r in val_rows],
              'mask_rate':0.15,'mask_rule':'80 % máscara, 10 % aleatorio, 10 % sin cambiar',
              'estimated_forward_flops_per_step':estimated_forward,'estimated_train_flops_per_model':estimated_train,
              'flops_note':'Estimación densa con 3x forward; omite softmax, normalización y optimizador; no es medición de tiempo.'},
          'majority_baseline':{'class':majority,'correct':int((y_val==majority).sum()),
                               'total':len(y_val),'accuracy':majority_accuracy},
          'models':results}
(OUT/'probe-data.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print('FLOPs densos estimados por modelo:',estimated_train,'base mayoritaria:',majority_accuracy,flush=True)
print('Salida:',OUT/'probe-data.json',flush=True)
