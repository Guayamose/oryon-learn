"""Anatomía y evaluación corta de modelos causales abiertos."""
import gc
import json
import math
import os
import platform
from pathlib import Path

import torch
import transformers
from transformers import AutoModelForCausalLM, AutoTokenizer

torch.manual_seed(2001)
torch.set_num_threads(1)
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
DTYPE = torch.float16 if DEVICE.type == 'cuda' else torch.float32
QUICK = os.environ.get('ORYON_QUICK') == '1'
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './llm-anatomia-output'))
OUT.mkdir(parents=True, exist_ok=True)
TEXT = 'La inteligencia artificial aprende de datos. Los modelos de lenguaje predicen el siguiente token.\n'
PROMPT = 'Explain in one sentence what a language model predicts.'
DEFAULT_MODELS = ('HuggingFaceTB/SmolLM2-135M,Qwen/Qwen2.5-0.5B-Instruct' if QUICK else
                  'HuggingFaceTB/SmolLM2-135M,Qwen/Qwen2.5-0.5B,Qwen/Qwen2.5-0.5B-Instruct')
MODELS = [name.strip() for name in os.environ.get('ORYON_MODELS', DEFAULT_MODELS).split(',') if name.strip()]
DEFAULT_REVISIONS = {
    'HuggingFaceTB/SmolLM2-135M': '93efa2f097d58c2a74874c7e644dbc9b0cee75a2',
    'Qwen/Qwen2.5-0.5B-Instruct': '7ae557604adf67be50417f59c2c2f167def9a775',
}
REVISIONS = {**DEFAULT_REVISIONS, **json.loads(os.environ.get('ORYON_REVISIONS_JSON', '{}'))}
assert MODELS
CASES = [
    ('hecho', 0, 'The capital of France is'),
    ('suma', 0, '2 + 3 ='),
    ('codigo', 0, 'def add(a, b):\n    return'),
    ('traduccion', 0, 'Translate English to Spanish.\ncat ->'),
    ('traduccion', 1, 'Translate English to Spanish.\ndog -> perro\ncat ->'),
    ('traduccion', 3, 'Translate English to Spanish.\ndog -> perro\nhouse -> casa\nwater -> agua\ncat ->'),
]


def parameter_breakdown(model):
    buckets = {'embedding': 0, 'atencion': 0, 'mlp': 0, 'salida_no_compartida': 0, 'otros': 0}
    # named_parameters elimina duplicados del mismo Parameter, incluidos embeddings ligados.
    for name, parameter in model.named_parameters():
        n = parameter.numel()
        if 'embed_tokens' in name or '.wte.' in name:
            key = 'embedding'
        elif '.self_attn.' in name or '.attn.' in name:
            key = 'atencion'
        elif '.mlp.' in name:
            key = 'mlp'
        elif name.startswith('lm_head.'):
            key = 'salida_no_compartida'
        else:
            key = 'otros'
        buckets[key] += n
    total = sum(p.numel() for p in model.parameters())
    assert sum(buckets.values()) == total
    input_weight = model.get_input_embeddings().weight
    output_weight = model.get_output_embeddings().weight
    return {'total_unico': total, 'categorias': buckets,
            'embedding_y_salida_comparten_parameter': input_weight is output_weight}


def token_metadata(tokenizer):
    return {'vocab_size_base': tokenizer.vocab_size, 'vocab_size_total': len(tokenizer),
            'special_tokens': tokenizer.special_tokens_map,
            'special_ids': tokenizer.all_special_ids,
            'bos_id': tokenizer.bos_token_id, 'eos_id': tokenizer.eos_token_id,
            'revision': tokenizer.init_kwargs.get('_commit_hash')}


def score_text(model, tokenizer):
    ids = tokenizer(TEXT, add_special_tokens=False)['input_ids']
    assert ids and tokenizer.decode(ids, clean_up_tokenization_spaces=False) == TEXT
    start = tokenizer.bos_token_id
    if start is None:
        start = tokenizer.eos_token_id
    if start is None:
        raise ValueError('El tokenizer no declara BOS ni EOS para condicionar el primer token')
    x = torch.tensor([[start] + ids], device=DEVICE)
    assert x.shape[1] <= model.config.max_position_embeddings
    with torch.inference_mode():
        logp = model(x).logits[0, :-1].float().log_softmax(-1)
        selected = logp.gather(-1, x[0, 1:, None]).squeeze(-1).cpu().double()
    nbytes = len(TEXT.encode('utf-8'))
    assert nbytes > 0 and len(ids) == len(selected) and torch.isfinite(selected).all()
    total = float(selected.sum())
    return {'text': TEXT, 'utf8_bytes': nbytes, 'context_id': start,
            'context_choice': 'BOS si existe; en otro caso EOS, añadido como prefijo',
            'token_ids': ids, 'token_strings': [tokenizer.decode([i], clean_up_tokenization_spaces=False) for i in ids],
            'logprobs_nats': selected.tolist(), 'sum_logprob_nats': total,
            'nats_per_token': -total / len(ids), 'perplexity': math.exp(-total / len(ids)),
            'bits_per_byte': -total / (nbytes * math.log(2)), 'include_eos_target': False}


def next_token_cases(model, tokenizer):
    result = []
    with torch.inference_mode():
        for task, examples, prompt in CASES:
            x = tokenizer(prompt, return_tensors='pt', add_special_tokens=False)['input_ids'].to(DEVICE)
            logits = model(x).logits[0, -1].float()
            logp = logits.log_softmax(-1)
            p = logp.exp()
            probs, ids = p.topk(10)
            result.append({'task': task, 'examples': examples, 'prompt': prompt,
                'prompt_token_ids': x[0].tolist(), 'prompt_tokens': x.shape[1],
                'entropy_bits': float((-(p * logp).sum() / math.log(2)).item()),
                'top_probability_sum': float(probs.sum().item()),
                'top': [{'id': int(i), 'token': tokenizer.decode([int(i)], clean_up_tokenization_spaces=False),
                         'prob': float(v)} for v, i in zip(probs.cpu(), ids.cpu())]})
    return result


def generate(model, tokenizer, instruct):
    messages = [{'role': 'user', 'content': PROMPT}]
    if instruct:
        text = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    else:
        text = PROMPT + '\n'
    x = tokenizer(text, return_tensors='pt', add_special_tokens=False)['input_ids'].to(DEVICE)
    with torch.inference_mode():
        output = model.generate(x, max_new_tokens=24 if QUICK else 64, do_sample=False,
                                pad_token_id=tokenizer.eos_token_id)
    continuation = output[0, x.shape[1]:].cpu().tolist()
    return {'instruction': PROMPT, 'actual_prompt': text, 'chat_template': instruct,
            'decoding': 'greedy', 'continuation_ids': continuation,
            'continuation': tokenizer.decode(continuation, skip_special_tokens=True,
                                             clean_up_tokenization_spaces=False)}


report = {'python': platform.python_version(), 'torch': torch.__version__,
          'transformers': transformers.__version__, 'device': str(DEVICE), 'dtype': str(DTYPE),
          'seed': 2001, 'quick': QUICK, 'models': {}}
for name in MODELS:
    print('Cargando', name, flush=True)
    options = {'revision': REVISIONS[name]} if name in REVISIONS else {}
    tokenizer = AutoTokenizer.from_pretrained(name, **options)
    model = AutoModelForCausalLM.from_pretrained(name, dtype=DTYPE, **options).to(DEVICE).eval()
    revision = getattr(model.config, '_commit_hash', None) or options.get('revision')
    entry = {'model_id': name, 'model_revision': revision,
             'tokenizer': token_metadata(tokenizer), 'parameters': parameter_breakdown(model),
             'score': score_text(model, tokenizer),
             'generation': generate(model, tokenizer, name.endswith('-Instruct'))}
    entry['tokenizer']['revision'] = entry['tokenizer']['revision'] or options.get('revision')
    if name == 'HuggingFaceTB/SmolLM2-135M':
        entry['next_token_cases'] = next_token_cases(model, tokenizer)
    report['models'][name] = entry
    print('Parámetros', entry['parameters'], flush=True)
    print('Texto: tokens', len(entry['score']['token_ids']),
          'ppl', entry['score']['perplexity'], 'bpb', entry['score']['bits_per_byte'], flush=True)
    print('Continuación:', repr(entry['generation']['continuation']), flush=True)
    with (OUT / 'report.json').open('w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    del model, tokenizer
    gc.collect()
    if DEVICE.type == 'cuda':
        torch.cuda.empty_cache()
print('Informe:', OUT / 'report.json', flush=True)
