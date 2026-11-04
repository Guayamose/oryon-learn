"""SentencePiece y diagnóstico de embeddings de modelos causales cacheados."""
import gc
import hashlib
import json
import math
import os
import platform
import tarfile
import urllib.request
from pathlib import Path
from importlib.metadata import version

import sentencepiece as spm
import tiktoken
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

def bytes_to_unicode():
    """Alfabeto reversible ByteLevel publicado con GPT-2."""
    bs = list(range(ord('!'), ord('~') + 1)) + list(range(ord('¡'), ord('¬') + 1)) + list(range(ord('®'), ord('ÿ') + 1))
    cs = list(bs)
    extra = 0
    for byte in range(256):
        if byte not in bs:
            bs.append(byte)
            cs.append(256 + extra)
            extra += 1
    return dict(zip(bs, map(chr, cs)))

SOURCE = 'https://dl.fbaipublicfiles.com/nllb/flores200_dataset.tar.gz'
SHA256 = 'b8b0b76783024b85797e5cc75064eb83fc5288b41e9654dabc7be6ae944011f6'
REVISIONS = {'gpt2': '607a30d783dfa663caf39e06633721c8d4cfcd7e',
             'HuggingFaceTB/SmolLM2-135M': '93efa2f097d58c2a74874c7e644dbc9b0cee75a2'}
LANGS = ('eng_Latn', 'spa_Latn', 'zho_Hans', 'arb_Arab', 'hin_Deva')
QUICK = os.environ.get('ORYON_QUICK') == '1'
LIMIT = int(os.environ.get('ORYON_LIMIT', '64' if QUICK else '0'))
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './unigram-output'))
OUT.mkdir(parents=True, exist_ok=True)
archive = Path(os.environ.get('ORYON_FLORES_ARCHIVE', str(OUT / 'flores200_dataset.tar.gz')))
if not archive.exists():
    archive.parent.mkdir(parents=True, exist_ok=True)
    urllib.request.urlretrieve(SOURCE, archive)
with archive.open('rb') as f:
    assert hashlib.file_digest(f, 'sha256').hexdigest() == SHA256, 'Hash de FLORES incorrecto'

corpus = []
with tarfile.open(archive, 'r:gz') as tar:
    for language in LANGS:
        rows = tar.extractfile(f'./flores200_dataset/dev/{language}.dev').read().decode('utf-8').splitlines()
        corpus.extend(rows[:LIMIT] if LIMIT else rows)
corpus_path = OUT / 'flores-train.txt'
corpus_path.write_text('\n'.join(corpus) + '\n', encoding='utf-8')
print('Corpus FLORES dev, frases:', len(corpus), 'SHA256:', hashlib.sha256(corpus_path.read_bytes()).hexdigest(), flush=True)

cases = {'aritmetica': '123456789 + 987654321 =', 'espanol': 'El niño aprende español.',
         'chino': '机器学习改变世界。', 'codigo': 'def suma(a, b):\n    return a + b'}
tokenizers = {}
for kind in ('unigram', 'bpe'):
    prefix = str(OUT / ('sp-' + kind))
    spm.set_random_generator_seed(2004)
    spm.SentencePieceTrainer.train(input=str(corpus_path), model_prefix=prefix, model_type=kind,
        vocab_size=2048 if QUICK else 8000, character_coverage=1.0, byte_fallback=True,
        hard_vocab_limit=False, shuffle_input_sentence=False, num_threads=1,
        normalization_rule_name='identity', remove_extra_whitespaces=False,
        add_dummy_prefix=True, minloglevel=2)
    sp = spm.SentencePieceProcessor(model_file=prefix + '.model')
    tokenizers[kind] = sp
    text = cases['espanol']
    spm.set_random_generator_seed(2004)
    samples = [sp.encode(text, out_type=str, enable_sampling=True, nbest_size=-1, alpha=0.25) for _ in range(3)]
    print(kind, 'vocabulario efectivo:', sp.vocab_size(), 'muestras estocásticas:', samples, flush=True)
    print('Semilla solicitada 2004; SentencePiece no garantiza reproducir cada muestra al reiniciarla en el mismo proceso.', flush=True)

arena = {'source': SOURCE, 'archive_sha256': SHA256, 'partition': 'dev',
         'languages': LANGS, 'limit_per_language': LIMIT,
         'corpus_sha256': hashlib.sha256(corpus_path.read_bytes()).hexdigest(),
         'sentencepiece_version': version('sentencepiece'), 'tiktoken_version': version('tiktoken'),
         'sentencepiece_options': {'normalization': 'identity', 'remove_extra_whitespaces': False,
             'add_dummy_prefix': True, 'byte_fallback': True, 'vocab_requested': 2048 if QUICK else 8000,
             'training': 'sin barajado, un hilo'}, 'cases': []}
for label, text in cases.items():
    encodings = {}
    for kind, sp in tokenizers.items():
        ids = sp.encode(text, out_type=int)
        decoded = sp.decode(ids)
        encodings['sp_' + kind] = {'ids': ids, 'pieces': sp.encode(text, out_type=str),
            'decoded': decoded, 'roundtrip_exact': decoded == text, 'vocab_size': sp.vocab_size()}
    for name in ('gpt2', 'cl100k_base'):
        enc = tiktoken.get_encoding(name)
        ids = enc.encode_ordinary(text)
        encodings[name] = {'ids': ids, 'token_bytes_hex': [enc.decode_single_token_bytes(i).hex() for i in ids],
                           'decoded': enc.decode(ids)}
        assert b''.join(enc.decode_single_token_bytes(i) for i in ids) == text.encode('utf-8')
    assert all(encodings[name]['decoded'] == text for name in ('gpt2', 'cl100k_base'))
    arena['cases'].append({'id': label, 'text': text, 'utf8_hex': text.encode('utf-8').hex(),
                           'characters': list(text), 'encodings': encodings})
(OUT / 'arena-data.json').write_text(json.dumps(arena, ensure_ascii=False, indent=2), encoding='utf-8')

torch.manual_seed(2004)
torch.set_num_threads(1)
device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
models = []
for name, revision in REVISIONS.items():
    print('Analizando', name, flush=True)
    tokenizer = AutoTokenizer.from_pretrained(name, revision=revision)
    model = AutoModelForCausalLM.from_pretrained(name, revision=revision, torch_dtype=torch.float32).to(device).eval()
    ein = model.get_input_embeddings().weight
    eout = model.get_output_embeddings().weight
    tied = ein is eout
    with torch.inference_mode():
        a = ein.float(); b = eout.float()
        ni = torch.linalg.vector_norm(a, dim=1)
        no = torch.linalg.vector_norm(b, dim=1)
        # F5..FF no pueden iniciar ningún escalar Unicode válido. Son controles
        # de byte del vocabulario ByteLevel, no una prueba de frecuencia de entrenamiento.
        vocab = tokenizer.get_vocab(); alphabet = bytes_to_unicode()
        refs = [vocab[alphabet[i]] for i in range(0xF5, 0x100) if alphabet[i] in vocab]
        # SmolLM2 carece de esas once filas; su media global es otro control,
        # no el detector propuesto para pesos atados en el artículo.
        reference_kind = 'bytes_invalidos' if len(refs) == 11 else 'media_global'
        center = b[refs].mean(dim=0) if len(refs) == 11 else b.mean(dim=0)
        cosine = torch.nn.functional.cosine_similarity(b, center[None, :], dim=1, eps=1e-12)
        ni_cpu, no_cpu, cos_cpu = ni.cpu(), no.cpu(), cosine.cpu()
        assert len(ni_cpu) == len(tokenizer) and torch.isfinite(cos_cpu).all()
        if tied:
            assert torch.equal(ni_cpu, no_cpu)
        order = torch.argsort(cos_cpu, descending=True).tolist()
        chosen = []
        for idx in order:
            if idx in tokenizer.all_special_ids or idx in refs:
                continue
            token = tokenizer.decode([idx], clean_up_tokenization_spaces=False)
            if not token.strip() or '\ufffd' in token or any(ord(c) < 32 for c in token):
                continue
            if tokenizer(token, add_special_tokens=False)['input_ids'] != [idx]:
                continue
            chosen.append((idx, token))
            if len(chosen) == 5:
                break
        probes = []
        for idx, token in chosen:
            prompts = [f'Repeat exactly: {token}\nAnswer:', f'Copy this text: {token}\nCopy:',
                       f'Write again: {token}\nAgain:']
            probabilities, greedy = [], []
            for prompt in prompts:
                ids = tokenizer(prompt, return_tensors='pt', add_special_tokens=False).input_ids.to(device)
                logits = model(ids).logits[0, -1].float()
                probabilities.append(float(logits.softmax(-1)[idx].item()))
                greedy.append(int(logits.argmax().item()))
            probes.append({'id': idx, 'token': token, 'input_norm': float(ni_cpu[idx]),
                           'reference_cosine': float(cos_cpu[idx]), 'prompts': prompts,
                           'next_token_probabilities': probabilities, 'greedy_next_ids': greedy,
                           'max_probability': max(probabilities)})
        points = [[round(float(ni_cpu[i]), 5), round(float(no_cpu[i]), 5), round(float(cos_cpu[i]), 5)]
                  for i in range(len(ni_cpu))]
    result = {'name': name, 'revision': revision, 'vocab_size': len(points), 'tied': tied,
              'reference_ids': refs, 'reference_kind': reference_kind,
              'reference_bytes_hex': [f'{i:02x}' for i in range(0xF5, 0x100)] if len(refs) == 11 else [],
              'points_columns': ['input_l2', 'output_l2', 'cosine_output_to_reference_mean'],
              'tokens_bytelevel': tokenizer.convert_ids_to_tokens(list(range(len(tokenizer)))),
              'points': points, 'probes': probes}
    print(name, 'filas:', len(points), 'compartidos:', tied, 'referencia:', refs, flush=True)
    for p in probes:
        print('  candidato', p['id'], repr(p['token']), 'coseno', round(p['reference_cosine'], 5),
              'máxima probabilidad en tres prefijos:', f"{p['max_probability']:.8g}", flush=True)
    # La cota requiere que el prefijo siga tokenizado igual y que cada nueva
    # fila y sesgo sean exactamente la media de las antiguas.
    prefix = 'The meaning of life is'
    old_ids = tokenizer(prefix, return_tensors='pt', add_special_tokens=False).input_ids.to(device)
    with torch.inference_mode():
        before = model(old_ids).logits[0, -1].float()
        old_v = before.numel()
        input_mean = model.get_input_embeddings().weight.detach().float().mean(dim=0)
        output_layer = model.get_output_embeddings()
        output_mean = output_layer.weight.detach().float().mean(dim=0)
        bias_mean = output_layer.bias.detach().float().mean() if output_layer.bias is not None else None
    assert tokenizer.add_tokens(['oryon_token_nuevo_zz42']) == 1
    model.resize_token_embeddings(len(tokenizer), mean_resizing=False)
    with torch.no_grad():
        model.get_input_embeddings().weight[old_v].copy_(input_mean)
        output_layer = model.get_output_embeddings()
        output_layer.weight[old_v].copy_(output_mean)
        if bias_mean is not None:
            output_layer.bias[old_v].copy_(bias_mean)
    new_ids = tokenizer(prefix, return_tensors='pt', add_special_tokens=False).input_ids.to(device)
    assert torch.equal(old_ids, new_ids)
    with torch.inference_mode():
        after = model(new_ids).logits[0, -1].float()
        max_delta = float((before - after[:old_v]).abs().max())
        kl = float(torch.logsumexp(after.double(), 0) - torch.logsumexp(before.double(), 0))
        bound = math.log1p(1 / old_v)
    assert max_delta < 2e-4 and -1e-6 <= kl <= bound + 2e-6
    result['vocab_expansion'] = {'new_token': 'oryon_token_nuevo_zz42', 'old_vocab': old_v,
        'new_vocab': len(tokenizer), 'unchanged_prefix': prefix, 'max_old_logit_delta': max_delta,
        'kl_nats': kl, 'jensen_bound_nats': bound, 'bias_averaged': bias_mean is not None}
    print('  expansión: KL', kl, 'cota', bound, 'error logits anteriores', max_delta, flush=True)
    # Entrenamiento continuo opcional para el lector. La prueba rápida reduce
    # deliberadamente el presupuesto y no demuestra adaptación del token.
    if name.endswith('SmolLM2-135M') and os.environ.get('ORYON_CONTINUE_TRAIN') == '1':
        training_path = os.environ.get('ORYON_CONTINUE_CORPUS')
        if training_path:
            lines = Path(training_path).read_text(encoding='utf-8').splitlines()
            corpus_kind = 'archivo del lector'
        elif QUICK:
            # Solo para probar el flujo: el sufijo es artificial y no mide adaptación útil.
            lines = [line + ' oryon_token_nuevo_zz42' for line in corpus]
            corpus_kind = 'FLORES con marcador artificial en cada línea, solo prueba rápida'
        else:
            raise ValueError('Indica ORYON_CONTINUE_CORPUS: archivo UTF-8 real para adaptación')
        lines = [line for line in lines if line.strip()]
        if len(lines) < 10:
            raise ValueError('El corpus continuo necesita al menos diez líneas')
        cut = max(1, int(len(lines) * 0.8))
        train_lines, heldout = lines[:cut], lines[cut:]
        new_id = old_v
        occurrences = sum(tokenizer(line, add_special_tokens=False).input_ids.count(new_id) for line in train_lines)
        heldout_occurrences = sum(tokenizer(line, add_special_tokens=False).input_ids.count(new_id) for line in heldout)
        if not occurrences or not heldout_occurrences:
            raise ValueError('El token añadido debe aparecer tanto en entrenamiento como en retención')
        steps = int(os.environ.get('ORYON_TRAIN_STEPS', '2' if QUICK else '1000'))
        accumulation = 1 if QUICK else 4
        optim = torch.optim.AdamW(model.parameters(), lr=2e-5)
        model.train()
        for step in range(steps):
            optim.zero_grad(set_to_none=True)
            losses = []
            for micro in range(accumulation):
                line = train_lines[(step * accumulation + micro) % len(train_lines)]
                batch = tokenizer(line, return_tensors='pt', add_special_tokens=False,
                                  truncation=True, max_length=128).input_ids.to(device)
                if batch.shape[1] < 2:
                    continue
                loss = model(batch, labels=batch).loss
                (loss / accumulation).backward()
                losses.append(float(loss.detach()))
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optim.step()
            if step == 0 or step == steps - 1:
                print('  adaptación paso', step + 1, 'loss', sum(losses) / max(1, len(losses)), flush=True)
        model.eval()
        with torch.inference_mode():
            val_losses = []
            for line in heldout[:8 if QUICK else 128]:
                batch = tokenizer(line, return_tensors='pt', add_special_tokens=False,
                                  truncation=True, max_length=128).input_ids.to(device)
                if batch.shape[1] >= 2:
                    val_losses.append(float(model(batch, labels=batch).loss))
        print('  corpus:', corpus_kind, '; token nuevo en entrenamiento / retención:', occurrences,
              '/', heldout_occurrences, 'loss media por frase retenida:',
              sum(val_losses) / len(val_losses) if val_losses else None, flush=True)
        save_dir = OUT / 'modelo-ampliado'
        model.save_pretrained(save_dir)
        tokenizer.save_pretrained(save_dir)
        result['continuous_training'] = {'steps': steps, 'gradient_accumulation': accumulation,
            'train_lines': len(train_lines), 'heldout_lines': len(heldout),
            'corpus_kind': corpus_kind,
            'corpus_sha256': hashlib.sha256(('\n'.join(lines) + '\n').encode('utf-8')).hexdigest(),
            'new_token_occurrences_in_train': occurrences, 'new_token_occurrences_heldout': heldout_occurrences,
            'heldout_mean_sentence_loss':
            sum(val_losses) / len(val_losses) if val_losses else None, 'checkpoint': str(save_dir)}
        del optim
        if 'loss' in locals(): del loss
        if 'batch' in locals(): del batch
    models.append(result)
    del model, tokenizer, ein, eout, a, b, center, ni, no, cosine
    del output_layer, input_mean, output_mean, bias_mean, before, after, old_ids, new_ids, logits, ids
    gc.collect()
    if device.type == 'cuda': torch.cuda.empty_cache()
report = {'seed': 2004, 'device': str(device), 'python': platform.python_version(),
          'torch': version('torch'), 'transformers': version('transformers'),
          'reference': 'https://arxiv.org/abs/2405.05417', 'models': models}
(OUT / 'embedding-data.json').write_text(json.dumps(report, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print('Datos guardados en', OUT, flush=True)
