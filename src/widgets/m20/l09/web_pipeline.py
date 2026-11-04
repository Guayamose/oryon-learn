"""Muestra real Common Crawl + FineWeb, extracción, filtros y redacción.

Dependencias: requests, warcio, trafilatura, fasttext o fasttext-new,
huggingface_hub, tokenizers; datatrove es opcional para la comparación.
"""
import gzip
import hashlib
import io
import ipaddress
import json
import os
import re
from collections import Counter
from pathlib import Path

import requests
import trafilatura
from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer
from warcio.archiveiterator import ArchiveIterator
try:
    import fasttext
    FASTTEXT_IMPLEMENTATION = 'fasttext'
except ImportError:
    import fasttext_new as fasttext
    FASTTEXT_IMPLEMENTATION = 'fasttext-new'

OUT = Path(os.environ.get('ORYON_CORPUS_DIR','./oryon-corpus'))
QUICK = os.environ.get('ORYON_QUICK') == '1'
LID_REPO = 'unrealists/FastTextLID'
LID_REV = '67e3c509e0af9c66007dededeadd73141b469748'
TOKEN_REPO = 'HuggingFaceTB/SmolLM2-135M'
TOKEN_REV = '93efa2f097d58c2a74874c7e644dbc9b0cee75a2'
COMMON_CRAWL = [
    {'filename':'crawl-data/CC-MAIN-2025-43/segments/1759648359293.23/warc/CC-MAIN-20251014214924-20251015004924-00758.warc.gz',
     'offset':686242195,'length':12675,'id':'CC-2025-43-get-started-a'},
    {'filename':'crawl-data/CC-MAIN-2025-43/segments/1759648664410.92/warc/CC-MAIN-20251016175923-20251016205923-00549.warc.gz',
     'offset':160581106,'length':12695,'id':'CC-2025-43-get-started-b'},
]


def sha(data): return hashlib.sha256(data).hexdigest()


def pii_redact(text):
    """Patrones deliberadamente limitados: no detectan toda información personal."""
    counts = {'email':0,'ipv4':0,'phone_es':0}
    def replace(kind):
        def inner(match):
            counts[kind] += 1
            return f'[{kind.upper()}]'
        return inner
    text = re.sub(r'(?<![\w.+-])[\w.+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}(?![\w-])', replace('email'), text)
    def ip(match):
        try:
            ipaddress.IPv4Address(match.group())
        except ValueError:
            return match.group()
        return replace('ipv4')(match)
    text = re.sub(r'(?<![\w.])(?:\d{1,3}\.){3}\d{1,3}(?![\w]|\.\d)', ip, text)
    text = re.sub(r'(?<![\w.+-])(?:\+34[ -]?)?[6789]\d{2}[ -]?\d{2}[ -]?\d{2}[ -]?\d{2}(?![\w]|\.\d)', replace('phone_es'), text)
    return text, counts


def duplicates(parts):
    seen, count, chars = set(), 0, 0
    for part in parts:
        if part in seen:
            count += 1
            chars += len(part)
        seen.add(part)
    return count, chars


def repetition(text, words):
    """Convención documentada, similar a datatrove: palabras separadas por espacios."""
    denominator = max(1,len(text))
    lines = text.splitlines() or ['']
    paras = re.split(r'\n{2,}',text.strip()) if text.strip() else ['']
    line_n,line_c = duplicates(lines)
    para_n,para_c = duplicates(paras)
    values = {'duplicate_line_fraction':line_n/len(lines), 'duplicate_line_chars':line_c/denominator,
              'duplicate_paragraph_fraction':para_n/len(paras), 'duplicate_paragraph_chars':para_c/denominator}
    for n in range(2,5):
        grams = Counter(' '.join(words[i:i+n]) for i in range(len(words)-n+1))
        gram,count = grams.most_common(1)[0] if grams else ('',0)
        values[f'top_{n}_gram_chars'] = len(gram)*count/denominator
    for n in range(5,11):
        seen, chars, i = set(),0,0
        while i <= len(words)-n:
            gram = tuple(words[i:i+n])
            if gram in seen:
                chars += sum(len(w) for w in gram)
                i += n
            else:
                seen.add(gram)
                i += 1
        values[f'duplicate_{n}_gram_chars'] = chars/denominator
    return values


def heuristic_metrics(text):
    words = re.findall(r'\S+',text)
    lines = text.splitlines() or ['']
    n = len(words)
    lower = {w.lower().strip('.,:;!?()[]"\'') for w in words}
    metrics = {'words':n, 'mean_word_length':sum(map(len,words))/max(n,1),
        'hash_per_word':text.count('#')/max(n,1),
        'ellipsis_per_word':(text.count('...')+text.count('…'))/max(n,1),
        'bullet_line_fraction':sum(line.lstrip().startswith(('•','-')) for line in lines)/len(lines),
        'ellipsis_line_fraction':sum(line.rstrip().endswith(('...','…')) for line in lines)/len(lines),
        'alpha_word_fraction':sum(any(c.isalpha() for c in word) for word in words)/max(n,1),
        'stopword_count':len(lower.intersection({'the','be','to','of','and','that','have','with'})),
        'punctuation_line_fraction':sum(bool(re.search(r'[.!?]["\']?\s*$',line)) for line in lines)/len(lines)}
    metrics.update(repetition(text,words))
    limits = {'duplicate_line_fraction':.30,'duplicate_paragraph_fraction':.30,
              'duplicate_line_chars':.20,'duplicate_paragraph_chars':.20,
              'top_2_gram_chars':.20,'top_3_gram_chars':.18,'top_4_gram_chars':.16,
              **{f'duplicate_{n}_gram_chars':v for n,v in zip(range(5,11),(.15,.14,.13,.12,.11,.10))}}
    passed = (50 <= n <= 100000 and 3 <= metrics['mean_word_length'] <= 10
        and metrics['hash_per_word'] <= .1 and metrics['ellipsis_per_word'] <= .1
        and metrics['bullet_line_fraction'] <= .9 and metrics['ellipsis_line_fraction'] <= .3
        and metrics['alpha_word_fraction'] >= .8 and metrics['stopword_count'] >= 2
        and all(metrics[k] <= v for k,v in limits.items()))
    return metrics, passed


def get_warc(spec):
    url = 'https://data.commoncrawl.org/'+spec['filename']
    start, length = int(spec['offset']), int(spec['length'])
    cache_dir = os.environ.get('ORYON_CC_WARC_DIR')
    if cache_dir:
        key = sha(f"{spec['filename']}:{start}:{length}".encode('utf-8'))
        folder = Path(cache_dir)
        manifest = json.loads((folder/'manifest.json').read_text(encoding='utf-8'))
        entry = manifest[key]
        if (entry['filename'],int(entry['offset']),int(entry['length'])) != (spec['filename'],start,length):
            raise ValueError('La procedencia del rango local no coincide')
        data = (folder/(key+'.warc.gz')).read_bytes()
        if sha(data) != entry['sha256']: raise ValueError('Hash del rango local incompatible')
    else:
        response = requests.get(url,headers={'Range':f'bytes={start}-{start+length-1}'},stream=True,timeout=45)
        response.raise_for_status()
        expected = f'bytes {start}-{start+length-1}/'
        if response.status_code != 206 or not response.headers.get('Content-Range','').startswith(expected):
            raise ValueError('El servidor no respetó el rango; no se descarga el WARC completo')
        data = response.content
    if len(data) != length: raise ValueError('Rango incompleto')
    payloads = []
    for record in ArchiveIterator(io.BytesIO(data)):
        if record.rec_type == 'response':
            # ArchiveIterator es perezoso: leer antes de avanzar al siguiente registro.
            payloads.append(record.content_stream().read())
    if len(payloads) != 1: raise ValueError('Se esperaba una respuesta WARC')
    return data,payloads[0]


def fineweb_rows():
    local = os.environ.get('ORYON_FINEWEB_SAMPLE_JSON')
    limit = int(os.environ.get('ORYON_WEB_DOCS','200' if QUICK else '5000'))
    if local:
        data = json.loads(Path(local).read_text(encoding='utf-8'))
        return data['rows'][:limit], {'type':'viewer sample','sha256':sha(Path(local).read_bytes()), 'sources':data['sources']}
    from datasets import load_dataset
    revision = '87f09149ef4734204d70ed1d046ddc9ca3f2b8f9'
    ds = load_dataset('HuggingFaceFW/fineweb-edu','sample-10BT',split='train',revision=revision,streaming=True)
    rows = []
    for i,row in enumerate(ds):
        rows.append({'source':'fineweb-edu','row_id':i,'text':row['text']})
        if len(rows) >= limit: break
    return rows, {'type':'stream','dataset':'HuggingFaceFW/fineweb-edu','revision':revision,'rows':len(rows)}


def main():
    OUT.mkdir(parents=True,exist_ok=True)
    compare = os.environ.get('ORYON_COMPARE_DATATROVE') == '1'
    if compare:
        from datatrove.data import Document
        from datatrove.pipeline.filters.gopher_quality_filter import GopherQualityFilter
        from datatrove.pipeline.filters.gopher_repetition_filter import GopherRepetitionFilter
        quality_filter, repetition_filter = GopherQualityFilter(), GopherRepetitionFilter()
    lid_path = hf_hub_download(LID_REPO,'fasttext/lid.176.ftz',revision=LID_REV)
    tokenizer_path = hf_hub_download(TOKEN_REPO,'tokenizer.json',revision=TOKEN_REV)
    lid, tokenizer = fasttext.load_model(lid_path), Tokenizer.from_file(tokenizer_path)
    warc_sources, raw = [], []
    specs = COMMON_CRAWL
    index = os.environ.get('ORYON_CC_INDEX_JSON')
    if index: specs = json.loads(Path(index).read_text(encoding='utf-8'))
    for spec in specs:
        data, html = get_warc(spec)
        extracted = trafilatura.extract(html,include_comments=False,include_tables=True)
        if extracted:
            raw.append({'id':spec['id'],'source':'warc','text':extracted})
        warc_sources.append({**spec,'range_sha256':sha(data),'html_bytes':len(html),
                             'extracted_bytes':len((extracted or '').encode('utf-8'))})
    fine, fine_source = fineweb_rows()
    raw.extend({'id':f"{r['source']}-{r['row_id']}",'source':r['source'],'text':r['text']} for r in fine)
    representative, records, private = {}, [], []
    for row in raw:
        text = row['text']
        digest = sha(text.encode('utf-8'))
        split_bucket = int(digest[:16],16)%10
        split = 'test' if split_bucket == 0 else ('validation' if split_bucket == 1 else 'train')
        labels, probabilities = lid.predict(text.replace('\n',' ')[:20000],k=-1)
        lang = {lab.removeprefix('__label__'):float(p) for lab,p in zip(labels,probabilities)}
        redacted, pii = pii_redact(text)
        metrics, passes = heuristic_metrics(text)
        datatrove = None
        if compare:
            doc = Document(text=text,id=row['id'])
            quality_result, repetition_result = quality_filter.filter(doc), repetition_filter.filter(doc)
            def unpack(result):
                return (bool(result[0]),result[1]) if isinstance(result,tuple) else (bool(result),None)
            q, q_reason = unpack(quality_result); rep, rep_reason = unpack(repetition_result)
            datatrove = {'quality_pass':q,'quality_reason':q_reason,'repetition_pass':rep,
                         'repetition_reason':rep_reason,'combined_pass':q and rep,'agrees':passes == (q and rep)}
        tokens = len(tokenizer.encode(text,add_special_tokens=False).ids)
        redacted_tokens = len(tokenizer.encode(redacted,add_special_tokens=False).ids)
        duplicate_of = representative.get(digest)
        representative.setdefault(digest,row['id'])
        records.append({'id':row['id'],'source':row['source'],'sha256':digest,'split':split,
            'text_preview':redacted[:120], 'bytes':len(text.encode('utf-8')), 'tokens':tokens,
            'redacted_bytes':len(redacted.encode('utf-8')), 'redacted_tokens':redacted_tokens,
            'language':max(lang,key=lang.get),'language_probability':lang.get('en'),
            'quality_score':None,'label':None,'metrics':metrics,'datatrove':datatrove,
            'flags':{'heuristic_pass':passes,'pii':sum(pii.values())>0,'pii_counts':pii,'toxic':None},
            'dedup_group':digest,'duplicate_of':duplicate_of})
        # El material completo queda en la salida local del lector, no en el JSON de la figura.
        private.append({'id':row['id'],'split':split,'text':redacted,'original_sha256':digest})
    provenance = {'warc_sources':warc_sources,'fineweb':fine_source,
        'warc_mode':'rangos locales' if os.environ.get('ORYON_CC_WARC_DIR') else 'HTTP Range Common Crawl',
        'language_model':{'repo':LID_REPO,'revision':LID_REV,'sha256':sha(Path(lid_path).read_bytes()),
                          'implementation':FASTTEXT_IMPLEMENTATION,'probability':'clase en, k=-1'},
        'tokenizer':{'repo':TOKEN_REPO,'revision':TOKEN_REV,'sha256':sha(Path(tokenizer_path).read_bytes())},
        'split':'SHA-256 del texto, primer entero hexadecimal módulo 10: 0 test, 1 validación',
        'heuristics':'aproximación explícita con segmentación por espacios; no equivale a todo Gopher/C4',
        'datatrove_comparison':'activada sobre el mismo texto original' if compare else 'no ejecutada; instala datatrove y fija ORYON_COMPARE_DATATROVE=1',
        'safety':'regex parcial; no garantiza eliminar toda información personal ni detecta toxicidad'}
    (OUT/'records.json').write_text(json.dumps({'provenance':provenance,'records':records},ensure_ascii=False,indent=2),encoding='utf-8')
    (OUT/'corpus-redacted.jsonl').write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in private),encoding='utf-8')
    print('Documentos:',len(records),'WARC extraídos:',sum(x['source']=='warc' for x in records),flush=True)
    print('Salidas:',OUT/'records.json',OUT/'corpus-redacted.jsonl',flush=True)


if __name__ == '__main__': main()
