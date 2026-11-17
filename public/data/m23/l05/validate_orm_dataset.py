"""Validación independiente previa al entrenamiento del corpus de 32 000 filas."""
import argparse,hashlib,json
from pathlib import Path
import train_generate_fast as common

ap=argparse.ArgumentParser()
ap.add_argument('--samples',required=True);ap.add_argument('--records',required=True)
ap.add_argument('--backend',choices=['vllm','transformers'],required=True)
ap.add_argument('--batch-problems',type=int,required=True)
args=ap.parse_args()
data=json.loads(Path(args.records).read_text(encoding='utf8'))
canonical=json.dumps(data[:2000],ensure_ascii=False,separators=(',',':')).encode('utf8')
if len(data)<2000 or hashlib.sha256(canonical).hexdigest()!=common.TRAIN_2000_SHA256:
    raise ValueError('Dataset base distinto de la revisión fijada')
rows=[json.loads(line) for line in Path(args.samples).read_text(encoding='utf8').splitlines()]
keys={(r['problem'],r['sample']) for r in rows}
if len(rows)!=32000 or keys!={(i,j) for i in range(2000) for j in range(16)}:
    raise ValueError('Faltan o se duplican muestras')
for r in rows:
    i=r['problem'];start=(i//args.batch_problems)*args.batch_problems
    reference=common.extract(data[i]['answer']);answer=common.extract(r['text'])
    seed=150000+(16*i if args.backend=='vllm' else start)
    if (r['question']!=data[i]['question'] or r['reference']!=reference or r['answer']!=answer
        or r['label']!=(None if answer is None else int(answer==reference))
        or r['batch_start']!=start or r['seed']!=seed
        or not 1<=r['tokens_salida']<=256 or (r['truncated'] and r['tokens_salida']!=256)):
        raise ValueError('Fila incoherente: '+str((i,r['sample'])))
for name,group in [('train',[r for r in rows if r['problem']<1800]),
                   ('valid',[r for r in rows if 1800<=r['problem']<2000])]:
    print(name,'filas',len(group),'positivas',sum(r['label']==1 for r in group),
          'negativas',sum(r['label']==0 for r in group),'sin extracción',sum(r['label'] is None for r in group),
          'truncadas',sum(r['truncated'] for r in group))
print('input SHA256',common.digest(args.samples))
