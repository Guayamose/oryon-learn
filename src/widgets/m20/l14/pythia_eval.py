"""Barrido reproducible de aritmética e ICL con modelos Pythia base.

Ejecución completa: python pythia_eval.py. ORYON_QUICK=1 reduce modelos y casos;
ORYON_OFFLINE=1 exige archivos en caché. ORYON_MODELS=14m limita a Pythia 14M.
ORYON_REVISION fija un snapshot; ORYON_PYTHIA_28=1 añade 2.8B si cabe.
El informe se guarda en ORYON_PYTHIA_OUT o ./oryon-pythia y no depende de .reports.
"""
import gc
import hashlib
import json
import math
import os
import random
import re
from pathlib import Path

import numpy as np
import torch
import transformers
from huggingface_hub import HfApi
from huggingface_hub.constants import HF_HUB_CACHE
from transformers import AutoModelForCausalLM, AutoTokenizer

QUICK = os.getenv('ORYON_QUICK') == '1'
OFFLINE = os.getenv('ORYON_OFFLINE') == '1'
OUT = Path(os.getenv('ORYON_PYTHIA_OUT', './oryon-pythia'))
DEVICE = 'cuda' if torch.cuda.is_available() else 'cpu'
SEED = 1401
MODELS = ['EleutherAI/pythia-14m', 'EleutherAI/pythia-70m'] if QUICK else [
    'EleutherAI/pythia-70m', 'EleutherAI/pythia-160m', 'EleutherAI/pythia-410m',
    'EleutherAI/pythia-1b', 'EleutherAI/pythia-1.4b',
]
if not QUICK and os.getenv('ORYON_PYTHIA_28') == '1':
    MODELS.append('EleutherAI/pythia-2.8b')
if os.getenv('ORYON_MODELS'):
    MODELS = [x.strip() if '/' in x else 'EleutherAI/pythia-' + x.strip()
              for x in os.environ['ORYON_MODELS'].split(',') if x.strip()]
    if not MODELS:
        raise ValueError('ORYON_MODELS no contiene modelos.')
torch.set_num_threads(1)


def levenshtein(a, b):
    previous = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        current = [i]
        for j, y in enumerate(b, 1):
            current.append(min(current[-1] + 1, previous[j] + 1, previous[j - 1] + (x != y)))
        previous = current
    return previous[-1]


def resolve_model(name):
    cache = Path(HF_HUB_CACHE) / ('models--' + name.replace('/', '--'))
    requested = os.getenv('ORYON_REVISION')
    if OFFLINE:
        main = cache / 'refs' / 'main'
        snapshots = cache / 'snapshots'
        choices = [p for p in snapshots.iterdir() if p.is_dir()] if snapshots.exists() else []
        revision = requested or (main.read_text(encoding='utf-8').strip() if main.exists() else None)
        if revision is None and len(choices) == 1: revision = choices[0].name
        path = snapshots / revision if revision else None
        if not path or not path.is_dir():
            raise FileNotFoundError(f'Snapshot local no identificado para {name}; fija ORYON_REVISION o descarga el modelo.')
        return str(path), revision, path
    revision = requested or HfApi().model_info(name, revision='main').sha
    if not revision: raise ValueError(f'No se pudo fijar la revisión de {name}')
    return name, revision, cache / 'snapshots' / revision


def file_hashes(snapshot):
    patterns = ('config.json','tokenizer.json','tokenizer_config.json','special_tokens_map.json',
                '*.safetensors','pytorch_model*.bin','*.safetensors.index.json')
    files = sorted({p for pattern in patterns for p in snapshot.glob(pattern) if p.is_file()})
    if not any(p.name.endswith(('.safetensors','.bin')) for p in files):
        raise FileNotFoundError('No se encontraron los pesos en el snapshot resuelto.')
    result = {}
    for path in files:
        h = hashlib.sha256()
        with path.open('rb') as stream:
            for block in iter(lambda:stream.read(1024*1024),b''): h.update(block)
        result[path.name] = h.hexdigest()
    return result


def make_items():
    randomizer = random.Random(SEED)
    pairs = randomizer.sample([(a, b) for a in range(10, 100) for b in range(10, 100)], 12 if QUICK else 100)
    arithmetic = [{'a': a, 'b': b, 'answer': str(a + b)} for a, b in pairs]
    train = randomizer.sample(range(100, 1000), 32)
    candidates = [n for n in range(100, 1000) if n not in set(train)]
    test = randomizer.sample(candidates, 8 if QUICK else 40)
    return arithmetic, train, test


def encoded_pair(tok, prompt, continuation):
    prefix = tok.encode(prompt, add_special_tokens=False)
    full = tok.encode(prompt + continuation, add_special_tokens=False)
    if not prefix or full[:len(prefix)] != prefix or len(full) == len(prefix):
        raise ValueError('La continuación cambia la tokenización del prefijo; modifica el separador.')
    return prefix, full


@torch.inference_mode()
def score(tok, model, prompt, continuation, brier=False):
    prefix, full = encoded_pair(tok, prompt, continuation)
    ids = torch.tensor([full], dtype=torch.long, device=DEVICE)
    logits = model(ids).logits[0, len(prefix)-1:len(full)-1].float()
    targets = ids[0, len(prefix):]
    logp = torch.log_softmax(logits, dim=-1)
    target_lp = logp.gather(1, targets[:, None])[:, 0]
    result = {'sum_logp': float(target_lp.sum().item()), 'token_logp': target_lp.cpu().tolist(),
              'target_ids': targets.cpu().tolist(), 'prefix_ids': prefix}
    if brier:
        probs = logp.exp()
        result['token_brier'] = (probs.square().sum(dim=-1) - 2*probs.gather(1, targets[:, None])[:, 0] + 1).cpu().tolist()
    del ids, logits, targets, logp, target_lp
    return result


@torch.inference_mode()
def arithmetic_run(tok, model, items):
    rows = []
    for item in items:
        prompt = f"Calculate the sum.\n{item['a']} + {item['b']} ="
        answer = ' ' + item['answer']
        reference = score(tok, model, prompt, answer, brier=True)
        ids = torch.tensor([reference['prefix_ids']], dtype=torch.long, device=DEVICE)
        generated = model.generate(ids, max_new_tokens=8, do_sample=False, pad_token_id=tok.eos_token_id)
        generated_ids = generated[0, ids.shape[1]:].tolist()
        text = tok.decode(generated_ids, skip_special_tokens=True)
        match = re.match(r'^\s*([+-]?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)(?![0-9]|[.,][0-9]|[eE])', text)
        extracted = match.group(1) if match else ''
        if extracted:
            prefix, full = encoded_pair(tok, prompt, ' ' + extracted)
            output_ids = full[len(prefix):]
        else:
            output_ids = []
        target_ids = reference['target_ids']
        dist = levenshtein(output_ids, target_ids)
        rows.append({**item, 'prompt':prompt, 'reference':answer, 'generated_text':text,
                     'generated_ids':generated_ids, 'extracted':extracted,
                     'extracted_ids':output_ids, 'exact':extracted == item['answer'],
                     'edit_distance':dist, 'edit_denominator':max(len(output_ids), len(target_ids)),
                     **reference})
    return rows


def context(train, k, mode, order, trial):
    selection = random.Random(SEED + 1000 + trial)
    examples = selection.sample(train, len(train))[:k]
    labels = random.Random(SEED + 2000 + trial)
    result = []
    for x in examples:
        label = x % 2
        if mode == 'inverted': label = 1-label
        if mode == 'random': label = labels.randrange(2)
        result.append({'x':x, 'label':label})
    if order == 'shuffled':
        random.Random(SEED + 3000 + trial).shuffle(result)
    return result


def prompt_for(demos, query):
    text = 'Classify each integer as even or odd.\n'
    for item in demos:
        text += f"Q: {item['x']}\nA: {'odd' if item['label'] else 'even'}\n"
    return text + f'Q: {query}\nA:'


def normalize_pair(v):
    m = max(v)
    z = [math.exp(x-m) for x in v]
    return [x/sum(z) for x in z]


@torch.inference_mode()
def icl_run(tok, model, train, test):
    records = []
    for shots in ([0, 2, 4] if QUICK else [0, 1, 2, 4, 8]):
        for mode in ('correct', 'random', 'inverted'):
            for order in ('fixed', 'shuffled'):
                for trial in range(2 if QUICK else 3):
                    demos = context(train, shots, mode, order, trial)
                    content_free = prompt_for(demos, 'N/A')
                    base = [score(tok, model, content_free, ' '+label)['sum_logp'] for label in ('even','odd')]
                    for x in test:
                        prompt = prompt_for(demos, x)
                        logp = [score(tok, model, prompt, ' '+label)['sum_logp'] for label in ('even','odd')]
                        calibrated = [logp[i]-base[i] for i in range(2)]
                        pred = int(logp[1] > logp[0]); cal_pred = int(calibrated[1] > calibrated[0]); truth=x%2
                        records.append({'shots':shots,'mode':mode,'order':order,'trial':trial,'query':x,
                                        'demos':demos,'prompt':prompt,'label':truth,'logp':logp,
                                        'content_free_logp':base,'candidate_probs':normalize_pair(logp),
                                        'pred':pred,'calibrated_pred':cal_pred,'correct':pred==truth,
                                        'calibrated_correct':cal_pred==truth,
                                        'consistent_correct':pred==(1-truth if mode=='inverted' and shots>0 else truth)})
    return records


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    arithmetic, train, test = make_items()
    report = {'seed':SEED,'quick':QUICK,'device':DEVICE,'torch':torch.__version__,'transformers':transformers.__version__,
              'items':{'arithmetic':arithmetic,'icl_train':train,'icl_test':test}, 'models':[],
              'protocol':{'arithmetic':'suma de dos enteros de dos dígitos; greedy hasta 8 tokens; primer número completo debe coincidir con la respuesta entera canónica',
                'edit':'distancia Levenshtein entre tokens de respuesta extraída y respuesta objetivo, dividida por la mayor longitud',
                'scoring':'teacher forcing, suma y media sobre tokens de la respuesta; Brier multiclase sobre todo el vocabulario',
                'icl':'paridad, demostraciones y consultas disjuntas; orden fijo o barajado, etiquetas correctas, aleatorias o invertidas',
                'calibration':'restar log-probabilidades de candidatas bajo entrada N/A, equivale a dividir por el sesgo y renormalizar',
                'limitations':'paridad es una tarea artificial; estas observaciones no generalizan a todas las tareas o familias'}}
    for name in MODELS:
        if name.endswith('2.8b') and (DEVICE != 'cuda' or torch.cuda.mem_get_info()[0] < 6.5*1024**3):
            print('Se omite 2.8B: memoria GPU libre insuficiente.', flush=True); continue
        load_id, revision, snapshot = resolve_model(name)
        tok = AutoTokenizer.from_pretrained(load_id, revision=revision, local_files_only=OFFLINE)
        model = AutoModelForCausalLM.from_pretrained(load_id, revision=revision, torch_dtype=torch.float16 if DEVICE=='cuda' else torch.float32,
                                                     local_files_only=OFFLINE).to(DEVICE).eval()
        model.config.use_cache = True
        hashes = file_hashes(snapshot)
        row = {'model_id':name,'revision':revision,'tokenizer_revision':revision,'files_sha256':hashes,
               'parameters':sum(p.numel() for p in model.parameters()),'vocab_size':model.config.vocab_size,
               'arithmetic':arithmetic_run(tok,model,arithmetic),'icl':icl_run(tok,model,train,test)}
        report['models'].append(row)
        raw=json.dumps(report,ensure_ascii=False,indent=2)
        (OUT/'pythia-report.json').write_text(raw,encoding='utf-8')
        print(name, 'completado; informe SHA256',hashlib.sha256(raw.encode('utf-8')).hexdigest(),flush=True)
        del model,tok;gc.collect()
        if DEVICE=='cuda':torch.cuda.empty_cache()


if __name__ == '__main__':
    main()
