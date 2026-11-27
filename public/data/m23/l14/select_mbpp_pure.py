"""Fija antes del modelo 50 tareas MBPP compatibles con el subconjunto puro."""
import hashlib
import json
from pathlib import Path
from random import Random
from datasets import load_dataset
from pure_python import check_pure

REV='4bb6404fdc6cacfda99d4ac4205087b89d32030c'
data=load_dataset('google-research-datasets/mbpp',revision=REV,split='test')
order=list(range(len(data)));Random(1430).shuffle(order)
accepted=[]
for index in order:
    row=data[index]
    if len(row['test_list'])<2:continue
    source='\n'.join([row.get('test_setup_code',''),row['code'],*row['test_list'],*row.get('challenge_test_list',[])])
    ok,_=check_pure(source)
    if ok:accepted.append({'index':index,'task_id':row['task_id'],
                           'reference_sha256':hashlib.sha256(source.encode()).hexdigest()})
    if len(accepted)==50:break
if len(accepted)!=50:raise RuntimeError('No hay suficientes tareas compatibles')
output=Path(__file__).with_name('mbpp_selected_pure.json')
if output.exists():raise FileExistsError(output)
output.write_text(json.dumps({'revision':REV,'split':'test','selection_seed':1430,
    'selection':'first 50 shuffled rows with reference and all tests accepted by pure_python',
    'filter_sha256':hashlib.sha256(Path(__file__).with_name('pure_python.py').read_bytes()).hexdigest(),
    'rows':accepted},indent=2),encoding='utf8')
print('50 tareas fijadas; SHA-256 manifiesto:',hashlib.sha256(output.read_bytes()).hexdigest())
