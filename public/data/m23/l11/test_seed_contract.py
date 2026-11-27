"""Valida el contrato de semillas con archivos sintéticos, no mide modelos."""
import json
import tempfile
from pathlib import Path
from compare_passk import read_run

rule='4100000 + problem*1000 + group*8 + child_index (0..7)'

def write(path, obj):
    path.write_text(json.dumps(obj), encoding='utf8')

def rejects(root):
    try:
        read_run(root)
    except ValueError:
        return
    raise AssertionError('El comparador aceptó un contrato incompatible')

with tempfile.TemporaryDirectory() as directory:
    root=Path(directory)
    protocol={'count':200,'samples':256,'backend':'vllm','seed_rule':rule}
    write(root/'protocol.json',protocol)
    for problem in range(200):
        samples=[{'correct':0,'format':0,'tokens_in':1,'tokens_out':2,'truncated':False,
                  'sample_seed':4100000+problem*1000+index,'token_ids':[10,11]} for index in range(256)]
        write(root/f'test-{problem:04d}.json',{'task':{},'samples':samples})
    read_run(root)
    protocol['seed_rule']='4100000 + problem*1000 + batch'
    write(root/'protocol.json',protocol);rejects(root)
    protocol['seed_rule']=rule;write(root/'protocol.json',protocol)
    path=root/'test-0000.json';row=json.loads(path.read_text(encoding='utf8'))
    row['samples'][8]['sample_seed']=row['samples'][1]['sample_seed']
    write(path,row);rejects(root)
    row['samples'][8]['sample_seed']=4100008;row['samples'][8]['token_ids']=[10]
    write(path,row);rejects(root)
print('Contrato sintético: regla antigua, solapamiento y longitud de IDs rechazados')
