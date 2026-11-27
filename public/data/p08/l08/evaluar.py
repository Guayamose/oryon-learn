"""Evaluación p08-l08; admite reanudar variantes sin depender de las demás."""
import os
import hashlib
import importlib.util
import importlib.metadata
import json
import math
import re
import random
from pathlib import Path
import gc

import torch
from datasets import load_dataset
from huggingface_hub import hf_hub_download
from peft import PeftModel
from transformers import AutoModelForCausalLM, AutoTokenizer
from lm_eval.tasks.ifeval.utils import process_results as ifeval_score
from langdetect import DetectorFactory

MODEL = 'Qwen/Qwen2.5-0.5B-Instruct'
REV = '7ae557604adf67be50417f59c2c2f167def9a775'
BASE_SHA256 = 'fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'
GSM_REV = '740312add88f781978c0658806c59bc2815b9866'
IFEVAL_REV = '966cd89545d6b6acfd7638bc708b98261ca58e84'
ROOT = Path(os.environ['P08_L04_DIR'])
DPO = Path(os.environ.get('P08_DPO_DIR', 'p08-dpo'))
GRPO = Path(os.environ.get('P08_GRPO_DIR', 'p08-grpo')) / 'g4-beta0.02/completo/final-adapter'
OUT = Path(os.environ.get('P08_FINAL_DIR', 'p08-final'))
OUT.mkdir(parents=True, exist_ok=True)
tok = AutoTokenizer.from_pretrained(MODEL, revision=REV, local_files_only=True)
tok.padding_side = 'left'
PLAN = {'generales': {'arc_easy': 2376, 'hellaswag': 2000}}

# Funciones extraídas del arnés de p08-l04; mismos tokens y extractores.
CWE_RE = re.compile(r'CWE-(\d+)')
def load_general():
    from datasets import load_dataset
    arc = load_dataset('allenai/ai2_arc', 'ARC-Easy', revision='210d026faf9955653af8916fad021475a3f00453', split='test')
    hs = load_dataset('Rowan/hellaswag', revision='218ec52e09a7e7462a5400043bb9a69a41d06b76', split='validation')

    def clean(t):
        t = t.strip().replace(' [title]', '. ')
        return re.sub('\\[.*?\\]', '', t).replace('  ', ' ')
    docs = {'arc_easy': [], 'hellaswag': []}
    for i in range(PLAN['generales']['arc_easy']):
        d = arc[i]
        docs['arc_easy'].append(('Question: ' + d['question'] + '\nAnswer:', d['choices']['text'], d['choices']['label'].index(d['answerKey'])))
    for i in range(PLAN['generales']['hellaswag']):
        d = hs[i]
        ctx = clean(d['activity_label'] + ': ' + d['ctx_a'] + ' ' + d['ctx_b'].capitalize())
        docs['hellaswag'].append((ctx, [clean(e) for e in d['endings']], int(d['label'])))
    return docs

def encode_pair(context, continuation):
    n = len(context) - len(context.rstrip())
    if n:
        context, continuation = (context[:-n], context[-n:] + continuation)
    whole = tok(context + continuation, add_special_tokens=False)['input_ids']
    ctx = tok(context, add_special_tokens=False)['input_ids']
    return (ctx, whole[len(ctx):])

@torch.no_grad()
def choice_loglikelihoods(model, chunk):
    """Proyecta solo posiciones de continuación; la atención conserva todo el prefijo."""
    seqs = [(a + b)[:-1] for _, _, a, b, _ in chunk]
    L = max(map(len, seqs))
    inp = torch.full((len(seqs), L), tok.pad_token_id, device='cuda')
    att = torch.zeros((len(seqs), L), dtype=torch.long, device='cuda')
    positions = torch.zeros((len(seqs), max(len(b) for _, _, _, b, _ in chunk)), dtype=torch.long, device='cuda')
    for r, (s, (_, _, a, b, _)) in enumerate(zip(seqs, chunk)):
        if not a or not b: raise ValueError('Contexto o continuación sin tokens')
        inp[r, :len(s)] = torch.tensor(s)
        att[r, :len(s)] = 1
        positions[r, :len(b)] = torch.arange(len(a) - 1, len(a) - 1 + len(b), device='cuda')
    logits = model(input_ids=inp, attention_mask=att, logits_to_keep=positions).logits
    ll = {}
    for r, (i, j, a, b, n) in enumerate(chunk):
        lp = logits[r, :len(b)].float().log_softmax(-1)
        value = lp.gather(-1, torch.tensor(b, device='cuda')[:, None]).sum().item()
        if not math.isfinite(value): raise ValueError(f'Log-verosimilitud no finita en opción {(i, j)}')
        ll[i, j] = (value, n)
    return ll


@torch.no_grad()
def score_choices(model, docs, batch=8):
    """acc: opción de mayor log-verosimilitud; acc_norm: la misma dividida por caracteres."""
    reqs = [(i, j, *encode_pair(ctx, ' ' + c), len(c)) for i, (ctx, cs, _) in enumerate(docs) for j, c in enumerate(cs)]
    ll = {}
    for k in range(0, len(reqs), batch):
        ll.update(choice_loglikelihoods(model, reqs[k:k + batch]))
    acc, acc_norm = ([], [])
    for i, (_, cs, gold) in enumerate(docs):
        v = [ll[i, j] for j in range(len(cs))]
        acc.append(int(max(range(len(v)), key=lambda j: v[j][0]) == gold))
        acc_norm.append(int(max(range(len(v)), key=lambda j: v[j][0] / v[j][1]) == gold))
    return {'acc': acc, 'acc_norm': acc_norm}

@torch.no_grad()
def classify(model, rows, batch=32):
    tok.padding_side = 'left'
    out = []
    for k in range(0, len(rows), batch):
        chunk = rows[k:k + batch]
        texts = [tok.apply_chat_template([{'role': 'user', 'content': r['prompt']}], add_generation_prompt=True, tokenize=False) for r in chunk]
        enc = tok(texts, return_tensors='pt', padding=True, add_special_tokens=False).to('cuda')
        gen = model.generate(**enc, max_new_tokens=12, do_sample=False, pad_token_id=tok.pad_token_id)
        for r, g in zip(chunk, gen[:, enc['input_ids'].shape[1]:]):
            answer = tok.decode(g, skip_special_tokens=True).strip()
            m = CWE_RE.search(answer)
            out.append({'id': r['id'], 'salida': answer, 'formato': int(bool(m)), 'correcto': int(bool(m) and int(m.group(1)) in r['gold'])})
    tok.padding_side = 'right'
    return out
scope = {'load_general': load_general, 'score_choices': score_choices, 'classify': classify}

spec = importlib.util.spec_from_file_location('verifier', Path(__file__).parent.parent / 'l07/gsm_verifier.py')
verifier = importlib.util.module_from_spec(spec)
spec.loader.exec_module(verifier)
gsm = load_dataset('openai/gsm8k', 'main', revision=GSM_REV, split='test').select(range(500))
ifeval = load_dataset('google/IFEval', revision=IFEVAL_REV, split='train')
test = json.loads((ROOT / 'test.json').read_text(encoding='utf-8'))
general = scope['load_general']()

def digest(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True,
                                     separators=(',', ':')).encode('utf-8')).hexdigest()

identities = {'cwe_sha256': digest(test), 'arc_sha256': digest(general['arc_easy']),
              'hellaswag_sha256': digest(general['hellaswag']),
              'gsm8k_sha256': digest([dict(r) for r in gsm]),
              'ifeval_sha256': digest([dict(r) for r in ifeval]),
              'chat_template_sha256': hashlib.sha256(str(tok.chat_template).encode('utf-8')).hexdigest()}

def memory_questions():
    cases = [(125000,2), (240000,4), (375000,8), (640000,2), (825000,4), (1150000,8),
             (1430000,2), (1760000,4), (2190000,8), (2530000,2), (2870000,4), (3190000,8)]
    return [{'id': f'mem-{i:02d}', 'prompt': f'Un tensor tiene {n} elementos y cada uno ocupa {b} bytes. '
            '¿Cuántos bytes ocupa? Responde solo con un entero.', 'answer': n*b} for i, (n,b) in enumerate(cases)]

@torch.no_grad()
def generate_one(model, text, max_tokens):
    inputs = tok.apply_chat_template([{'role': 'user', 'content': text}], tokenize=True, add_generation_prompt=True,
                                     return_tensors='pt', return_dict=True).to('cuda')
    output = model.generate(**inputs, max_new_tokens=max_tokens, do_sample=False, pad_token_id=tok.eos_token_id)
    return tok.decode(output[0, inputs['input_ids'].shape[-1]:], skip_special_tokens=True).strip()

def resumable_rows(path, expected_ids, make_row):
    """Reanuda únicamente filas completas y alineadas; una línea truncada exige revisión."""
    rows = []
    if path.exists():
        with path.open(encoding='utf-8') as file:
            for line in file:
                if not line.endswith('\n'):
                    raise ValueError(f'Última línea incompleta en {path}')
                rows.append(json.loads(line))
    if len(rows) > len(expected_ids) or any(row['id'] != expected_ids[i] for i, row in enumerate(rows)):
        raise ValueError(f'Filas desalineadas en {path}')
    with path.open('a', encoding='utf-8') as file:
        for i in range(len(rows), len(expected_ids)):
            row = make_row(i)
            if row['id'] != expected_ids[i]:
                raise ValueError(f'Identificador inesperado en {path}: {row["id"]}')
            file.write(json.dumps(row, ensure_ascii=False) + '\n')
            file.flush()
            os.fsync(file.fileno())
            rows.append(row)
    return rows

@torch.no_grad()
def evaluate(model, partial, fixed_only=False):
    random.seed(0)
    DetectorFactory.seed = 0
    def stage(name, callback):
        path = partial / f'{name}.json'
        if path.exists():
            return json.loads(path.read_text(encoding='utf-8'))
        value = callback()
        temporary = path.with_suffix('.json.tmp')
        with temporary.open('w', encoding='utf-8') as file:
            json.dump(value, file, ensure_ascii=False)
            file.flush(); os.fsync(file.fileno())
        os.replace(temporary, path)
        return value
    result = {'cwe': stage('cwe', lambda: scope['classify'](model, test))}
    for task, docs in general.items():
        result[task] = stage(task, lambda docs=docs: scope['score_choices'](model, docs))
    def memory_results():
        rows = []
        for r in memory_questions():
            answer = generate_one(model, r['prompt'], 16)
            extracted = int(answer) if re.fullmatch(r'[0-9]+', answer) else None
            rows.append({'id': r['id'], 'answer': answer, 'correct': int(extracted == r['answer'])})
        return rows
    result['memory'] = stage('memory', memory_results)
    if fixed_only:
        return result
    def gsm_row(i):
        row = gsm[i]
        prompt = (row['question'] + '\nSolve the problem. End with exactly one numeric final answer in '
                  '<respuesta>number</respuesta> and write nothing after the closing tag.')
        text = generate_one(model, prompt, 128)
        if i % 50 == 0: print('GSM8K', i, '/500', flush=True)
        return {'id': i, 'answer': text, **verifier.verify(text, verifier.gsm_gold(row['answer']))}
    result['gsm8k'] = resumable_rows(partial / 'gsm8k.jsonl', list(range(len(gsm))), gsm_row)
    def ifeval_row(i):
        row = ifeval[i]
        text = generate_one(model, row['prompt'], 1280)
        metrics = ifeval_score(row, [text])
        if i % 50 == 0: print('IFEval', i, '/', len(ifeval), flush=True)
        return {'id': row['key'], 'answer': text, 'metrics': metrics}
    result['ifeval'] = resumable_rows(partial / 'ifeval.jsonl', [row['key'] for row in ifeval], ifeval_row)
    return result

def hash_path(path):
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(path.iterdir()) if p.is_file()}

def verify_base():
    path = hf_hub_download(MODEL, 'model.safetensors', revision=REV, local_files_only=True)
    h = hashlib.sha256()
    with open(path, 'rb') as stream:
        for chunk in iter(lambda: stream.read(8 * 1024 * 1024), b''):
            h.update(chunk)
    if h.hexdigest() != BASE_SHA256:
        raise ValueError('La huella de los pesos de la base no coincide con la revisión fijada')
    return h.hexdigest()


def choose_dpo():
    expected = (0.05, 0.1, 0.5)
    files = [DPO / f'beta-{beta:g}.json' for beta in expected]
    if any(not p.is_file() for p in files): raise RuntimeError('Falta completar el barrido DPO')
    records = [json.loads(p.read_text(encoding='utf-8')) for p in files]
    if any(record['beta'] != beta for record, beta in zip(records, expected)):
        raise ValueError('Un resultado DPO no coincide con su beta')
    baseline = json.loads((DPO / 'sft-dev.json').read_text(encoding='utf-8'))
    expected_ids = [row['id'] for row in json.loads((ROOT / 'dev.json').read_text(encoding='utf-8'))]
    if [row['id'] for row in baseline] != expected_ids or not expected_ids:
        raise ValueError('La referencia SFT no corresponde al desarrollo congelado')
    sft_hash = hashlib.sha256((ROOT / 'adaptadores/r64-att-0.0002/adapter_model.safetensors').read_bytes()).hexdigest()
    for record in records:
        provenance, dev = record['provenance'], record['dev']
        if (provenance['model'], provenance['revision'], provenance['base_sha256'], provenance['adapter_sha256']) != (MODEL, REV, BASE_SHA256, sft_hash):
            raise ValueError('El barrido DPO procede de otra base o referencia SFT')
        if [row['id'] for row in dev] != expected_ids:
            raise ValueError('La evaluación DPO no corresponde al desarrollo congelado')
        difference = sum(row['correct'] - ref['correct'] for row, ref in zip(dev, baseline)) / len(dev)
        if not math.isfinite(record['vs_sft']['difference']) or not math.isclose(difference, record['vs_sft']['difference'], abs_tol=1e-12):
            raise ValueError('La diferencia DPO guardada no coincide con las respuestas')
    # Regla fijada antes de abrir la prueba: mejor diferencia de exactitud en desarrollo; desempate beta menor.
    choice = max(records, key=lambda r: (r['vs_sft']['difference'], -r['beta']))
    return DPO / f"beta-{choice['beta']:g}", choice['beta']

def selected_variants(value):
    """Conserva el orden del protocolo aunque se pidan solo algunas variantes."""
    allowed = ('base', 'sft', 'dpo', 'grpo')
    requested = [item.strip() for item in value.split(',')]
    if not requested or any(item not in allowed for item in requested) or len(set(requested)) != len(requested):
        raise ValueError('P08_VARIANTS debe contener variantes únicas: base,sft,dpo,grpo')
    return [name for name in allowed if name in requested]


def main():
    selected = selected_variants(os.environ.get('P08_VARIANTS', 'base,sft,dpo,grpo'))
    phase = os.environ.get('P08_STAGE', 'all')
    if phase not in ('fixed', 'all'): raise ValueError('P08_STAGE debe ser fixed o all')
    dpo, beta = choose_dpo() if 'dpo' in selected else (None, None)
    base_sha256 = verify_base()
    variants = {'base': None, 'sft': ROOT / 'adaptadores/r64-att-0.0002', 'dpo': dpo, 'grpo': GRPO}
    for name in selected:
        adapter = variants[name]
        selected_beta = beta if name == 'dpo' else None
        if adapter is not None and not adapter.is_dir(): raise FileNotFoundError(adapter)
        target = OUT / f'{name}.json'
        adapter_hashes = hash_path(adapter) if adapter else None
        partial = OUT / f'{name}-partial'
        partial.mkdir(exist_ok=True)
        manifest = {'script_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                    'verifier_sha256': hashlib.sha256((Path(__file__).parent.parent / 'l07/gsm_verifier.py').read_bytes()).hexdigest(),
                    'model': MODEL, 'revision': REV, 'base_weights_sha256': base_sha256, 'adapter_sha256': adapter_hashes,
                    'identidades': identities, 'torch': torch.__version__, 'gpu': torch.cuda.get_device_name(),
                    'packages': {name: importlib.metadata.version(name) for name in
                                 ('transformers', 'peft', 'datasets', 'lm-eval', 'langdetect')},
                    'gsm_max_tokens': 128, 'ifeval_max_tokens': 1280, 'decoding': 'greedy'}
        manifest_path = partial / 'manifest.json'
        if not manifest_path.exists() and any(partial.iterdir()):
            raise ValueError(f'El parcial de {name} no tiene manifiesto')
        if manifest_path.exists() and json.loads(manifest_path.read_text(encoding='utf-8')) != manifest:
            raise ValueError(f'El manifiesto del parcial {name} no coincide')
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
        if target.exists():
            metadata = json.loads(target.read_text(encoding='utf-8'))['metadata']
            if metadata['evaluation_manifest'] != manifest or metadata['dpo_beta_selected_on_dev'] != selected_beta:
                raise ValueError(f'El resultado existente de {name} no coincide con esta ejecución')
            print(name, 'ya guardado', flush=True)
            continue
        model = AutoModelForCausalLM.from_pretrained(MODEL, revision=REV, dtype=torch.bfloat16,
                                                     device_map='cuda', local_files_only=True)
        if adapter is not None: model = PeftModel.from_pretrained(model, adapter)
        model.eval()
        result = evaluate(model, partial, fixed_only=(phase == 'fixed'))
        if phase == 'fixed':
            print(name, 'etapas CWE, generales y memoria guardadas; generación larga pendiente', flush=True)
            del model; gc.collect(); torch.cuda.empty_cache()
            continue
        metadata = {'modelo': MODEL, 'revision': REV, 'adapter_sha256': adapter_hashes,
                    'base_weights_sha256': base_sha256,
                    'identidades': identities, 'torch': torch.__version__, 'gpu': torch.cuda.get_device_name(),
                    'gsm8k_revision': GSM_REV, 'ifeval_revision': IFEVAL_REV,
                    'ifeval_protocol': 'chat Qwen, greedy, 1280 tokens, lm-eval 0.4.13',
                    'evaluation_manifest': manifest,
                    'dpo_beta_selected_on_dev': selected_beta,
                    'gguf': 'pendiente'}
        temporary = target.with_suffix('.json.tmp')
        with temporary.open('w', encoding='utf-8') as file:
            json.dump({'metadata': metadata, 'results': result}, file, ensure_ascii=False)
            file.flush(); os.fsync(file.fileno())
        os.replace(temporary, target)
        print(name, 'guardado', flush=True)
        del model; gc.collect(); torch.cuda.empty_cache()

if __name__ == '__main__': main()
