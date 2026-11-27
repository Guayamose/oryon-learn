"""Construye datos de figura a partir de una campaña MBPP completa."""
import json
from pathlib import Path
import sys
from analyze_mbpp import analyze

MODEL='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf'
REV='bb5d59e06d9551d752d08b292a50eb208b07ab1f'
DATA_REV='4bb6404fdc6cacfda99d4ac4205087b89d32030c'
SHAS=['dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
      '539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a']


def build(lines):
    if not lines or 'metadata' not in lines[0]:raise ValueError('missing metadata')
    metadata=lines[0]['metadata'];rows=lines[1:]
    if (metadata.get('model'),metadata.get('model_revision'),metadata.get('dataset_revision'))!=(MODEL,REV,DATA_REV):
        raise ValueError('unexpected revisions')
    if metadata.get('expected_model_sha256')!=SHAS or len(metadata.get('indices',[]))!=50:
        raise ValueError('expected fixed model and 50 tasks')
    analysis=analyze(rows,expected=50);analysis['metadata']=metadata
    examples=[]
    for row in rows:
        if row['method']!='reflexion':continue
        candidates=row['candidates'];reflections=row['reflections']
        steps=[]
        for i,item in enumerate(candidates):
            steps.append({'raw':item['raw'],'visible_pass':item['visible_pass'],
                          'visible_feedback':item['feedback'],
                          'memory':[entry['text'] for entry in reflections[:i]]})
        examples.append({'task_id':row['task_id'],'steps':steps,'success':row['success']})
    return {'metadata':metadata,'analysis':analysis,'examples':examples,
            'limitation':'public MBPP tests; visible feedback only; common ceilings do not imply identical spending'}


if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit('usage: build_mbpp_figure.py results.jsonl output.json')
    output=Path(sys.argv[2])
    if output.exists():raise ValueError('refusing to overwrite existing figure data')
    lines=[json.loads(line) for line in Path(sys.argv[1]).read_text(encoding='utf8').splitlines()]
    output.write_text(json.dumps(build(lines),ensure_ascii=False,indent=2),encoding='utf8')
