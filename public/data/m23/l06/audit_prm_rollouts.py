"""Verifica la procedencia y las etiquetas de continuaciones PRM guardadas."""
import argparse
from collections import Counter
import gzip
import hashlib
import json
from pathlib import Path

import answer_extract_v2 as extractor
import train_generate_fast as extractor_helper

REV='989aa7980e4cf806f80c7fef2b1adb7bc71aa306'
MODEL_SHA='dd924a11b4c220f385b51ffa522daea7c9f3d850e31b162bb5661df483c6d3ee'
SOURCE_SHA='9b455bdf65e2766014d96ca0c1927040d36493f267f0b62f0e760bb925a4757b'

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--samples',required=True)
    ap.add_argument('--output',required=True);ap.add_argument('--allow-partial',action='store_true');args=ap.parse_args()
    root=Path(args.run);source=Path(args.samples);p=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    required={'model_revision':REV,'samples_sha256':SOURCE_SHA,'problems':300,'rollouts':8,'max_new_tokens':256,
              'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,'backend':'vllm',
              'batch_prefixes':8,'max_active_sequences':64,'max_model_length':1024,'kv_cache_mib':768,
              'gpu_memory_utilization':.55,'eager':False,'vllm':'0.26.0+cu129',
              'seed_rule':'230000 + 100000*problem + 8*step; vLLM usa base+índice para cada una de 8 muestras',
              'code_sha256':digest(Path(__file__).with_name('generate_prm_vllm.py')),
              'extractor_sha256':digest(extractor.__file__),'helper_sha256':digest(extractor_helper.__file__)}
    if digest(source)!=SOURCE_SHA or any(p.get(k)!=v for k,v in required.items()) or p.get('model_sha256',{}).get('model.safetensors')!=MODEL_SHA:
        raise ValueError('El protocolo no corresponde a la campaña fijada')
    with gzip.open(source,'rt',encoding='utf8') as f:
        rows=[r for line in f if line.strip() for r in [json.loads(line)] if r['problem']<300 and r['sample']==0]
    if len(rows)!=300 or {r['problem'] for r in rows}!=set(range(300)):raise ValueError('Fuente incompleta')
    expected={}
    for row in rows:
        lines=[s for s in row['text'].splitlines() if s.strip()]
        for step in range(len(lines)):
            expected[(row['problem'],step)]=(row,'\n'.join(lines[:step+1]))
    if len(expected)!=4297:raise ValueError('Número de prefijos esperado distinto')
    files=sorted(root.glob('p*-s*.json'));seen=set();counts=Counter();hashes={}
    for path in files:
        row=json.loads(path.read_text(encoding='utf8'));key=(row['problem'],row['step'])
        if key not in expected or key in seen or path.name!=f'p{key[0]:04d}-s{key[1]:04d}.json':
            raise ValueError('Prefijo extra, duplicado o mal nombrado')
        original,prefix=expected[key]
        if (row['question'],row['reference'],row['prefix'])!=(original['question'],original['reference'],prefix):
            raise ValueError('Prefijo no coincide con la fuente')
        if len(row['continuations'])!=8:raise ValueError('Grupo incompleto')
        for item in row['continuations']:
            if not isinstance(item.get('text'),str) or not isinstance(item.get('truncated'),bool):raise ValueError('Continuación incompatible')
            answer=extractor.extract(prefix+item['text'],truncated=item['truncated'])
            if item.get('answer')!=answer or item.get('correct')!=(None if answer is None else int(answer==original['reference'])):
                raise ValueError('Extracción o etiqueta distinta')
            counts['continuaciones']+=1;counts['extraidas']+=answer is not None;counts['truncadas']+=item['truncated']
        seen.add(key);hashes[path.name]=digest(path)
    if not args.allow_partial and seen!=set(expected):raise ValueError('Campaña de continuaciones incompleta')
    output={'scope':'Auditoría de continuaciones y extracción; no mide exactitud del PRM ni corrección de pasos.',
            'complete':seen==set(expected),'prefixes':len(seen),'expected_prefixes':len(expected),'counts':dict(counts),
            'protocol_sha256':digest(root/'protocol.json'),'source_sha256':SOURCE_SHA,'audit_code_sha256':digest(__file__),
            'files_sha256':hashes,
            'seed_note':'La regla de semilla está fijada por código y protocolo; los archivos conservan textos, no IDs ni semillas individuales.'}
    Path(args.output).write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
    print('Prefijos auditados:',len(seen),'de',len(expected),'continuaciones:',counts['continuaciones'])

if __name__=='__main__':main()
