"""Prepara datos de figura solo tras campaña completa y 80 revisiones explícitas."""
import json
from pathlib import Path
import sys
from analyze_pal import analyze
from annotate_errors import validate

EXPECTED_HASHES={
    'qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf':'dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
    'qwen2.5-7b-instruct-q4_k_m-00002-of-00002.gguf':'539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a',
}


def build(lines,annotations):
    if not lines or 'metadata' not in lines[0]:raise ValueError('missing metadata')
    metadata=lines[0]['metadata'];rows=lines[1:]
    if metadata.get('n_per_family')!=500 or metadata.get('gsm8k_revision')!='740312add88f781978c0658806c59bc2815b9866':
        raise ValueError('full fixed GSM8K campaign required')
    if metadata.get('model_sha256')!=EXPECTED_HASHES:raise ValueError('unexpected model hashes')
    result=analyze(rows,expected=500)
    validate(annotations,rows,per_method=40)
    index={(row['id'],row['method'],row['family']):row for row in rows}
    examples=[]
    for annotation in annotations:
        row=index[(annotation['id'],annotation['method'],annotation['family'])]
        examples.append({**annotation,'question':row['question'],'expected':row['answer'],
                         'parsed':row['parsed'],'model_output':row['model_output'],
                         'observation':row.get('observation'),'error':row.get('error')})
    return {'metadata':metadata,'analysis':result,'examples':examples,
            'review':'Etiquetas revisadas por el asistente; no son anotaciones humanas ni independientes.'}


if __name__=='__main__':
    if len(sys.argv)!=4:raise SystemExit('usage: build_pal_figure.py results.jsonl annotations.json output.json')
    source=Path(sys.argv[1]);output=Path(sys.argv[3])
    if output.exists():raise ValueError('refusing to overwrite existing figure data')
    lines=[json.loads(line) for line in source.read_text(encoding='utf8').splitlines()]
    annotations=json.loads(Path(sys.argv[2]).read_text(encoding='utf8'))
    output.write_text(json.dumps(build(lines,annotations),ensure_ascii=False,indent=2),encoding='utf8')
