"""FLORES-200: fertilidad de tokenizadores y granularidades reproducibles."""
import hashlib
import json
import os
import platform
import re
import tarfile
import unicodedata
import urllib.request
from pathlib import Path
from importlib.metadata import version

from transformers import AutoTokenizer
from tokenizers import Tokenizer, models, trainers, pre_tokenizers, decoders

SOURCE = 'https://dl.fbaipublicfiles.com/nllb/flores200_dataset.tar.gz'
SHA256 = 'b8b0b76783024b85797e5cc75064eb83fc5288b41e9654dabc7be6ae944011f6'
LANGS = {'eng_Latn': 'inglés', 'spa_Latn': 'español', 'zho_Hans': 'chino simplificado',
         'arb_Arab': 'árabe estándar', 'hin_Deva': 'hindi'}
QUICK = os.environ.get('ORYON_QUICK') == '1'
LIMIT = int(os.environ.get('ORYON_LIMIT', 64 if QUICK else 0))
OUT = Path(os.environ.get('ORYON_OUTPUT_DIR', './fertilidad-output'))
OUT.mkdir(parents=True, exist_ok=True)
archive = Path(os.environ.get('ORYON_FLORES_ARCHIVE', str(OUT / 'flores200_dataset.tar.gz')))
if not archive.exists():
    archive.parent.mkdir(parents=True, exist_ok=True)
    print('Descargando archivo oficial FLORES-200:', SOURCE, flush=True)
    urllib.request.urlretrieve(SOURCE, archive)
with archive.open('rb') as f:
    digest = hashlib.file_digest(f, 'sha256').hexdigest()
if digest != SHA256:
    raise ValueError('El hash del archivo FLORES-200 no coincide con la versión declarada')

corpus = {}
with tarfile.open(archive, 'r:gz') as t:
    for part in ('dev', 'devtest'):
        corpus[part] = {}
        for lang in LANGS:
            member = f'./flores200_dataset/{part}/{lang}.{part}'
            rows = t.extractfile(member).read().decode('utf-8').splitlines()
            assert all(rows), 'Hay una línea vacía inesperada'
            corpus[part][lang] = rows[:LIMIT] if LIMIT else rows
        assert len({len(x) for x in corpus[part].values()}) == 1

train = corpus['dev']
test = corpus['devtest']
print('FLORES-200, líneas por idioma dev / devtest:', len(train['eng_Latn']), len(test['eng_Latn']), flush=True)
# Fragmentos no vacíos separados por espacios: no pretende segmentar palabras del chino.
fragments = lambda text: re.findall(r'\S+', text)
all_train = [line for lang in LANGS for line in train[lang]]
word_vocab = {w for line in all_train for w in fragments(line)}
char_vocab = {ch for line in all_train for ch in line}


def summarize(lengths, texts):
    total = sum(lengths)
    total_bytes = sum(len(text.encode('utf-8')) for text in texts)
    fragment_count = sum(len(fragments(text)) for text in texts)
    assert total > 0
    return {'sentences': len(texts), 'tokens_total': total, 'bytes_total': total_bytes,
            'mean_tokens': total / len(texts), 'bytes_per_token': total_bytes / total,
            'whitespace_fragments': fragment_count,
            'tokens_per_whitespace_fragment': total / fragment_count if fragment_count else None,
            'mean_attention_quadratic': sum(n * n for n in lengths) / len(lengths),
            'tokens_per_sentence': lengths}


def unknown_fraction(texts, kind):
    all_words = [word for line in texts for word in fragments(line)]
    if kind == 'byte':
        missing = 0
    elif kind == 'char':
        missing = sum(any(ch not in char_vocab for ch in word) for word in all_words)
    elif kind == 'word':
        missing = sum(word not in word_vocab for word in all_words)
    else:
        raise ValueError(kind)
    return {'unknown_words': missing, 'words': len(all_words),
            'unknown_word_fraction': missing / len(all_words) if all_words else 0.}


def collect(id, label, vocab_size, encode, unknown_kind):
    langs = {}
    for lang, texts in test.items():
        lengths = [len(encode(line)) for line in texts]
        stats = summarize(lengths, texts)
        stats.update(unknown_fraction(texts, unknown_kind))
        langs[lang] = stats
    base = langs['eng_Latn']['mean_tokens']
    for stats in langs.values():
        stats['tokens_per_sentence_vs_english'] = stats['mean_tokens'] / base
        stats['attention_quadratic_vs_english'] = stats['mean_attention_quadratic'] / langs['eng_Latn']['mean_attention_quadratic']
    return {'id': id, 'label': label, 'vocab_size': vocab_size, 'by_language': langs}


units = [
    collect('bytes', 'Bytes UTF-8', 256, lambda x: list(x.encode('utf-8')), 'byte'),
    collect('caracteres', 'Puntos de código', len(char_vocab) + 1, list, 'char'),
    collect('palabras', 'Fragmentos por espacios', len(word_vocab) + 1, fragments, 'word'),
]
for size in (512, 1024, 2048):
    tokenizer = Tokenizer(models.BPE())
    tokenizer.pre_tokenizer = pre_tokenizers.ByteLevel(add_prefix_space=False)
    tokenizer.decoder = decoders.ByteLevel()
    trainer = trainers.BpeTrainer(vocab_size=size, initial_alphabet=pre_tokenizers.ByteLevel.alphabet(),
                                  show_progress=False, min_frequency=2)
    tokenizer.train_from_iterator(all_train, trainer=trainer)
    def encode(text, tok=tokenizer):
        ids = tok.encode(text, add_special_tokens=False).ids
        assert tok.decode(ids, skip_special_tokens=False) == text
        return ids
    units.append(collect(f'bpe-{size}', f'BPE por bytes, objetivo {size}', tokenizer.get_vocab_size(), encode, 'byte'))

print('Granularidades sobre devtest, por idioma:', flush=True)
for unit in units:
    print(unit['label'], '| vocabulario', unit['vocab_size'], flush=True)
    for lang, values in unit['by_language'].items():
        byte_t2 = units[0]['by_language'][lang]['mean_attention_quadratic']
        print(LANGS[lang], '| tokens/frase', round(values['mean_tokens'], 8),
              '| OOV por fragmento', round(values['unknown_word_fraction'], 8),
              '| media T²', round(values['mean_attention_quadratic'], 8),
              '| media T² / bytes', round(values['mean_attention_quadratic'] / byte_t2, 8), flush=True)

models = [
    ('GPT-2', 'gpt2', '607a30d783dfa663caf39e06633721c8d4cfcd7e'),
    ('SmolLM2-135M base', 'HuggingFaceTB/SmolLM2-135M', '93efa2f097d58c2a74874c7e644dbc9b0cee75a2'),
    ('Qwen2.5-0.5B-Instruct', 'Qwen/Qwen2.5-0.5B-Instruct', '7ae557604adf67be50417f59c2c2f167def9a775'),
]
pretrained = []
for label, repo, revision in models:
    tokenizer = AutoTokenizer.from_pretrained(repo, revision=revision)
    langs = {}
    for lang, texts in test.items():
        counts = []
        mismatch_count, first_mismatch = 0, None
        nfc_matches, decoded_bytes, special_occurrences = 0, 0, 0
        for text in texts:
            ids = tokenizer(text, add_special_tokens=False)['input_ids']
            decoded = tokenizer.decode(ids, clean_up_tokenization_spaces=False)
            decoded_bytes += len(decoded.encode('utf-8'))
            special_occurrences += sum(i in tokenizer.all_special_ids for i in ids)
            if decoded != text:
                mismatch_count += 1
                nfc_matches += int(decoded == unicodedata.normalize('NFC', text))
                if first_mismatch is None:
                    first_mismatch = {'original': text, 'decodificado': decoded,
                                      'bytes_original': len(text.encode('utf-8')),
                                      'bytes_decodificado': len(decoded.encode('utf-8'))}
            counts.append(len(ids))
        langs[lang] = summarize(counts, texts)
        langs[lang]['roundtrip_mismatches'] = mismatch_count
        langs[lang]['roundtrip_mismatches_equal_nfc'] = nfc_matches
        langs[lang]['decoded_bytes_total'] = decoded_bytes
        langs[lang]['special_token_occurrences'] = special_occurrences
        langs[lang]['first_roundtrip_mismatch'] = first_mismatch
    english = langs['eng_Latn']['mean_tokens']
    for stats in langs.values():
        stats['tokens_per_sentence_vs_english'] = stats['mean_tokens'] / english
    normalizer = json.loads(tokenizer.backend_tokenizer.to_str()).get('normalizer')
    pretrained.append({'label': label, 'repo': repo, 'revision': revision,
                       'vocab_base': tokenizer.vocab_size, 'vocab_total': len(tokenizer),
                       'normalizer': normalizer, 'by_language': langs})
    print(label, {LANGS[k]: round(v['mean_tokens'], 3) for k, v in langs.items()},
          'round-trip distinto', {LANGS[k]: v['roundtrip_mismatches'] for k, v in langs.items()}, flush=True)
    for lang, values in langs.items():
        print(LANGS[lang], '| bytes entrada/decodificados', values['bytes_total'], values['decoded_bytes_total'],
              '| diferencias / iguales a NFC', values['roundtrip_mismatches'],
              values['roundtrip_mismatches_equal_nfc'],
              '| tokens especiales', values['special_token_occurrences'], flush=True)

report = {'source': SOURCE, 'source_card': 'https://github.com/facebookresearch/flores/blob/main/flores200/README.md',
          'license': 'CC BY-SA 4.0', 'sha256': digest, 'split_train': 'dev', 'split_test': 'devtest',
          'selection': 'primeras líneas por índice de cada idioma, sin normalización Unicode',
          'train_per_language': len(train['eng_Latn']), 'test_per_language': len(test['eng_Latn']),
          'language_names': LANGS, 'python': platform.python_version(),
          'versions': {'transformers': version('transformers'), 'tokenizers': version('tokenizers')},
          'word_definition': 'fragmento no vacío separado por espacios; no es segmentación lingüística china',
          'word_unrepresentable_definition': 'byte/BPE 0; carácter si incluye código ausente de dev; palabra si el fragmento está ausente de dev',
          'vocabulary_scope': 'vocabulario conjunto de dev de los cinco idiomas; +1 UNK para caracteres y palabras',
          'warning': 'El tokenizador de palabras descarta separadores; longitud y OOV son controles ilustrativos, no un codec reversible.',
          'units': units, 'pretrained': pretrained}
with (OUT / 'fertility-report.json').open('w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print('Informe:', OUT / 'fertility-report.json', flush=True)
