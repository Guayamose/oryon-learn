"""Prepara candidatos del profesor antes de conocer el tamaño STaR final."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
from transformers import AutoTokenizer
import answer_extract_v2 as extractor
import star_local as star

REV_TEACHER='ad9f0ae0864d7fbcd1cd905e3c6c5b069cc8b562'
MODEL_SHA='fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--model-path',required=True);ap.add_argument('--teacher-samples',required=True)
    ap.add_argument('--teacher-audit',required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
    base=Path(args.model_path);corpus=Path(args.teacher_samples);root=corpus.parent
    protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    completed=json.loads((root/'completed.json').read_text(encoding='utf8'))
    audit=json.loads(Path(args.teacher_audit).read_text(encoding='utf8'))
    if (base.name!=star.REV or digest(base/'model.safetensors')!=MODEL_SHA or
        protocol.get('model_revision')!=REV_TEACHER or protocol.get('count')!=300 or protocol.get('samples')!=8 or
        digest(corpus)!=completed.get('teacher_sha256') or audit.get('corpus_sha256')!=digest(corpus) or
        audit.get('audit_code_sha256')!=digest(Path(__file__).with_name('audit_reasoning_teacher.py'))):
        raise ValueError('Profesor, auditoría o alumno incompatibles')
    tok=AutoTokenizer.from_pretrained(base,local_files_only=True)
    with gzip.open(corpus,'rt',encoding='utf8') as f:rows=[json.loads(line) for line in f if line.strip()]
    expected={(i,j) for i in range(300) for j in range(8)}
    if len(rows)!=2400 or {(r['problem'],r['sample']) for r in rows}!=expected:raise ValueError('Corpus incompleto')
    seen={};pool=[];unknown=0;too_long=0
    for row in rows:
        answer=extractor.extract(row['text'],truncated=row['truncated'])
        if answer is None:unknown+=1;continue
        message={'role':'user','content':star.prompt(row['question'])}
        ids=tok.apply_chat_template([message,{'role':'assistant','content':row['text']}],tokenize=True,return_dict=False)
        if len(ids)>768:too_long+=1;continue
        key=' '.join(row['text'].lower().split());prev=seen.setdefault(row['problem'],set())
        if answer!=row['reference'] or key in prev or len(prev)>=2:continue
        prev.add(key);pool.append({'problem':row['problem'],'question':row['question'],'text':row['text']})
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    (out/'teacher_pool.json').write_text(json.dumps(pool,ensure_ascii=False,indent=2),encoding='utf8')
    meta={'scope':'Candidatos train antes de conocer el tamaño final STaR; no es selección de test ni ajuste.',
          'teacher_sha256':digest(corpus),'teacher_protocol_sha256':digest(root/'protocol.json'),
          'teacher_audit_sha256':digest(args.teacher_audit),'base_model_sha256':MODEL_SHA,
          'tokenizer_sha256':digest(base/'tokenizer.json'),'code_sha256':digest(__file__),
          'star_code_sha256':digest(Path(star.__file__)),'extractor_sha256':digest(Path(extractor.__file__)),
          'candidate_count':len(pool),'problems_represented':len({r['problem'] for r in pool}),
          'unknown_extractions':unknown,'over_768_after_extraction':too_long,
          'pool_sha256':digest(out/'teacher_pool.json'),
          'note':'Corrección final y deduplicación no prueban que los pasos intermedios sean correctos.'}
    (out/'pool-manifest.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding='utf8')
    print('Candidatos docentes:',len(pool),'problemas representados:',meta['problems_represented'])

if __name__=='__main__':main()
