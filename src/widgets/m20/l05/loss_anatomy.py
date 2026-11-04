"""Pérdida causal por posición, frecuencia de referencia y corpus."""
import gc
import hashlib
import json
import math
import os
import platform
import random
import unicodedata
from collections import Counter, defaultdict
from importlib.metadata import version
from pathlib import Path

import pyarrow.parquet as pq
import torch
from huggingface_hub import hf_hub_download
from transformers import AutoModelForCausalLM, AutoTokenizer

SEED = 2005
QUICK = os.environ.get('ORYON_QUICK') == '1'
N_EVAL = int(os.environ.get('ORYON_EVAL_PER_DOMAIN', '64' if QUICK else '200'))
N_REFERENCE = int(os.environ.get('ORYON_REFERENCE_PER_DOMAIN', '500' if QUICK else '3000'))
MAX_CHARS = int(os.environ.get('ORYON_MAX_CHARS', '256' if QUICK else '512'))
MAX_TOKENS = int(os.environ.get('ORYON_MAX_TOKENS', '256' if QUICK else '512'))
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './anatomia-perdida-output'))
OUT.mkdir(parents=True, exist_ok=True)
torch.manual_seed(SEED)
torch.set_num_threads(1)
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
DTYPE = torch.float16 if DEVICE.type == 'cuda' else torch.float32
MODELS = [
    ('HuggingFaceTB/SmolLM2-135M', '93efa2f097d58c2a74874c7e644dbc9b0cee75a2'),
    ('Qwen/Qwen2.5-0.5B-Instruct', '7ae557604adf67be50417f59c2c2f167def9a775'),
]
CORPORA = [
    {'label':'WikiText-2', 'repo':'Salesforce/wikitext',
     'revision':'b08601e04326c79dfdd32d625aee71d232d685c3',
     'folder':'wikitext-2-raw-v1', 'columns':['text'],
     'url':'https://huggingface.co/datasets/Salesforce/wikitext'},
    {'label':'HellaSwag', 'repo':'Rowan/hellaswag',
     'revision':'218ec52e09a7e7462a5400043bb9a69a41d06b76',
     'folder':'data', 'columns':['ctx'],
     'url':'https://huggingface.co/datasets/Rowan/hellaswag'},
    {'label':'ARC Easy', 'repo':'allenai/ai2_arc',
     'revision':'210d026faf9955653af8916fad021475a3f00453',
     'folder':'ARC-Easy', 'columns':['question','choices'],
     'url':'https://huggingface.co/datasets/allenai/ai2_arc'},
]

def sha(path):
    with open(path, 'rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def text_of(row, label):
    if label == 'WikiText-2':
        text = row['text']
    elif label == 'HellaSwag':
        text = row['ctx']
    else:
        choices = row['choices']
        text = row['question'] + '\n' + '\n'.join(
            f'{tag}. {value}' for tag, value in zip(choices['label'], choices['text']))
    # Corta la misma cadena por caracteres antes de tokenizar; no se añaden
    # respuestas de referencia ni se separan documentos con atención compartida.
    return unicodedata.normalize('NFC', text.strip()[:MAX_CHARS])

def load_rows(spec, split):
    filename = spec['folder'] + '/' + split + '-00000-of-00001.parquet'
    path = hf_hub_download(spec['repo'], filename, revision=spec['revision'], repo_type='dataset')
    rows = pq.read_table(path, columns=spec['columns']).to_pylist()
    return rows, {'filename':filename, 'sha256':sha(path), 'rows':len(rows)}

tokenizers = [AutoTokenizer.from_pretrained(name, revision=revision) for name, revision in MODELS]
reference_docs, selected_docs, provenance = [], [], []
for domain_index, spec in enumerate(CORPORA):
    train_rows, train_meta = load_rows(spec, 'train')
    eval_rows, eval_meta = load_rows(spec, 'validation')
    train_order = list(range(len(train_rows)))
    eval_order = list(range(len(eval_rows)))
    random.Random(SEED + domain_index).shuffle(train_order)
    random.Random(SEED + 100 + domain_index).shuffle(eval_order)
    ref = []
    for row_id in train_order:
        text = text_of(train_rows[row_id], spec['label'])
        if len(text) >= 5:
            ref.append((domain_index, row_id, text))
        if len(ref) >= N_REFERENCE:
            break
    chosen, rejected = [], Counter()
    for row_id in eval_order:
        text = text_of(eval_rows[row_id], spec['label'])
        if len(text) < 5:
            rejected['corta'] += 1
            continue
        all_ids = [t(text, add_special_tokens=False)['input_ids'] for t in tokenizers]
        if any(not ids or len(ids) > MAX_TOKENS for ids in all_ids):
            rejected['sin_tokens_o_excede_limite'] += 1
            continue
        if any(t.decode(ids, clean_up_tokenization_spaces=False) != text for t, ids in zip(tokenizers, all_ids)):
            rejected['roundtrip_distinto'] += 1
            continue
        chosen.append({'domain':domain_index, 'row':row_id, 'text':text, 'ids':all_ids})
        if len(chosen) >= N_EVAL:
            break
    if len(chosen) < N_EVAL:
        raise ValueError(f'No hay suficientes cadenas válidas en {spec["label"]}')
    reference_docs.extend(ref)
    selected_docs.extend(chosen)
    provenance.append({**spec, 'train':train_meta, 'validation':eval_meta,
        'reference_rows':[i for _, i, _ in ref], 'evaluation_rows':[x['row'] for x in chosen],
        'rejected':dict(rejected)})
    print(spec['label'], 'referencia train:', len(ref), 'validación:', len(chosen),
          'rechazos:', dict(rejected), flush=True)
    del train_rows, eval_rows

def frequency_group(n):
    if n == 0: return '0'
    if n == 1: return '1'
    if n <= 5: return '2 a 5'
    if n <= 20: return '6 a 20'
    if n <= 100: return '21 a 100'
    return 'más de 100'

def summarize(records, tokenizer):
    groups = {'position':defaultdict(list), 'frequency':defaultdict(list), 'domain':defaultdict(list)}
    for record in records:
        domain, row, position, token_id, loss, reference_count = record
        groups['position'][str((position - 1) // 16)].append(record)
        groups['frequency'][frequency_group(reference_count)].append(record)
        groups['domain'][str(domain)].append(record)
    output = {}
    for mode, mapping in groups.items():
        results = []
        for key, items in mapping.items():
            total = math.fsum(r[4] for r in items)
            by_token = defaultdict(lambda:[0., 0])
            for r in items:
                by_token[r[3]][0] += r[4]
                by_token[r[3]][1] += 1
            top = sorted(by_token.items(), key=lambda x:(-x[1][0], x[0]))[:5]
            results.append({'key':key, 'count':len(items), 'loss_sum':total, 'mean_loss':total/len(items),
                'documents':len({(r[0],r[1]) for r in items}),
                'top':[{'id':int(i), 'piece':tokenizer.convert_ids_to_tokens(int(i)),
                        'loss_sum':v[0], 'count':v[1]} for i,v in top]})
        if mode == 'position': results.sort(key=lambda x:int(x['key']))
        if mode == 'domain': results.sort(key=lambda x:int(x['key']))
        if mode == 'frequency':
            order = ['0','1','2 a 5','6 a 20','21 a 100','más de 100']
            results.sort(key=lambda x:order.index(x['key']))
        output[mode] = results
    return output

reports = []
for model_index, (name, revision) in enumerate(MODELS):
    tokenizer = tokenizers[model_index]
    frequencies = Counter()
    for _, _, text in reference_docs:
        frequencies.update(tokenizer(text, add_special_tokens=False)['input_ids'])
    print('Modelo:', name, 'tokens de referencia:', sum(frequencies.values()), flush=True)
    model = AutoModelForCausalLM.from_pretrained(name, revision=revision, dtype=DTYPE).to(DEVICE).eval()
    start_id = tokenizer.bos_token_id if tokenizer.bos_token_id is not None else tokenizer.eos_token_id
    if start_id is None: raise ValueError('Se necesita un token inicial declarado')
    records, document_results = [], []
    with torch.inference_mode():
        for doc in selected_docs:
            ids = doc['ids'][model_index]
            x = torch.tensor([[start_id] + ids[:-1]], device=DEVICE)
            target = torch.tensor(ids, device=DEVICE)
            logits = model(x, use_cache=False).logits[0]
            losses = []
            for first in range(0, len(ids), 16):
                last = min(first+16, len(ids))
                chunk = logits[first:last].float()
                true = chunk.gather(1, target[first:last,None]).squeeze(1)
                losses.extend((torch.logsumexp(chunk,dim=1)-true).cpu().tolist())
            assert len(losses) == len(ids) and all(math.isfinite(v) and v >= 0 for v in losses)
            document_results.append({'domain':doc['domain'], 'row':doc['row'], 'bytes':len(doc['text'].encode('utf-8')),
                'tokens':len(ids), 'nll_nats':math.fsum(losses),
                'text_sha256':hashlib.sha256(doc['text'].encode('utf-8')).hexdigest()})
            records.extend([[doc['domain'], doc['row'], i+1, token_id, float(loss), frequencies[token_id]]
                            for i, (token_id,loss) in enumerate(zip(ids,losses))])
            del x, target, logits, chunk, true
    total_loss = math.fsum(x['nll_nats'] for x in document_results)
    total_bytes = sum(x['bytes'] for x in document_results)
    total_tokens = sum(x['tokens'] for x in document_results)
    assert total_bytes > 0 and total_tokens == len(records)
    summary = summarize(records, tokenizer)
    for mode in summary.values():
        assert sum(x['count'] for x in mode) == total_tokens
        assert math.isclose(math.fsum(x['loss_sum'] for x in mode), total_loss, rel_tol=1e-10, abs_tol=1e-8)
    result = {'name':name, 'revision':revision, 'tokenizer_revision':revision,
        'start_id':start_id, 'start_kind':'BOS' if tokenizer.bos_token_id is not None else 'EOS',
        'reference_tokens':sum(frequencies.values()), 'tokens':total_tokens,
        'bytes':total_bytes, 'nll_nats':total_loss, 'mean_nll_nats_per_token':total_loss/total_tokens,
        'bits_per_byte':total_loss/(math.log(2)*total_bytes), 'documents':document_results,
        'record_columns':['domain','row','position_1_based','token_id','nll_nats','reference_frequency'],
        'records':records, 'groups':summary}
    print('  tokens:', total_tokens, 'bytes:', total_bytes, 'NLL/token:', total_loss/total_tokens,
          'bits/byte:', result['bits_per_byte'], flush=True)
    for mode, bins in summary.items():
        for item in bins:
            print(' ', mode, item['key'], 'n:', item['count'], 'documentos:', item['documents'],
                  'NLL media:', item['mean_loss'], 'suma:', item['loss_sum'],
                  'piezas que más suman:', [(t['id'], t['piece'], t['count'], t['loss_sum']) for t in item['top']], flush=True)
    reports.append(result)
    del model
    gc.collect()
    if DEVICE.type == 'cuda': torch.cuda.empty_cache()
assert [[(d['domain'],d['row'],d['bytes'],d['text_sha256']) for d in m['documents']] for m in reports][0] == \
       [[(d['domain'],d['row'],d['bytes'],d['text_sha256']) for d in m['documents']] for m in reports][1]
report = {'seed':SEED, 'quick':QUICK, 'device':str(DEVICE), 'dtype':str(DTYPE),
    'python':platform.python_version(), 'torch':version('torch'), 'transformers':version('transformers'),
    'pyarrow':version('pyarrow'), 'selection':{'max_chars':MAX_CHARS, 'max_tokens_per_model':MAX_TOKENS,
    'normalization':'NFC', 'context':'BOS si existe, si no EOS; sin plantilla, cada documento separado',
    'cut':'prefijo común de caracteres antes de codificar; EOS final no puntuado',
    'reference':'train, frecuencias observadas en muestra separada, no datos de preentrenamiento'},
    'corpora':provenance, 'models':reports}
(OUT / 'loss-data.json').write_text(json.dumps(report, ensure_ascii=False, separators=(',',':')), encoding='utf-8')
print('Datos:', OUT / 'loss-data.json', flush=True)
