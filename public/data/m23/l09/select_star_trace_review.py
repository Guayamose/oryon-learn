"""Fija una muestra reproducible para revisar cadenas aceptadas por STaR."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import answer_extract_v2 as extractor
import star_local as star

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--star-output',required=True)
    ap.add_argument('--train-records',required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
    run=Path(args.star_output);source=Path(args.train_records)
    protocol=json.loads((run/'protocol.json').read_text(encoding='utf8'))
    if protocol.get('backend')=='vllm':
        code_valid=(protocol.get('family')=='gsm8k' and protocol.get('pilot') is False and
                    protocol.get('samples_per_problem')==8 and
                    protocol.get('generator_sha256')==digest(Path(__file__).with_name('star_vllm_phases.py')) and
                    protocol.get('training_code_sha256')==digest(Path(star.__file__)))
    else:
        code_valid=(protocol.get('samples')==8 and protocol.get('code_sha256')==digest(Path(star.__file__)))
    if (protocol.get('revision')!=star.REV or protocol.get('train_count')!=300 or protocol.get('test_count')!=200 or
        protocol.get('rounds')!=3 or protocol.get('train_sha256')!=digest(source) or not code_valid):
        raise ValueError('Se requiere la campaña STaR GSM8K completa y su fuente')
    problems=json.loads(source.read_text(encoding='utf8'))[:300]
    candidates=[];sources=[]
    for round_id in range(3):
        training=run/f'training-{round_id}.json';examples=json.loads(training.read_text(encoding='utf8'))
        # Rehacer la selección a partir de las respuestas persistidas evita que
        # un training JSON aislado se presente como evidencia de generación.
        if examples!=star.build_dataset(run,round_id,300):
            raise ValueError('Ejemplos de ajuste no coinciden con las generaciones conservadas')
        adapter=run/f'adapter-{round_id+1}';completion=json.loads((adapter/'completed.json').read_text(encoding='utf8'))
        config=json.loads((adapter/'run_config.json').read_text(encoding='utf8'))
        expected=hashlib.sha256(json.dumps(examples,sort_keys=True,ensure_ascii=False).encode('utf8')).hexdigest()
        if (not examples or len(examples)!=completion.get('examples') or expected!=config.get('examples_sha256') or
            digest(adapter/'adapter_model.safetensors')!=completion.get('adapter_sha256')):
            raise ValueError('Ejemplos o adaptador de una ronda no coinciden')
        for position,row in enumerate(examples):
            i=row['problem']
            if not 0<=i<300 or row['question']!=problems[i]['question']:
                raise ValueError('Ejemplo no corresponde al problema train')
            reference=extractor.extract(problems[i]['answer'])
            answer=extractor.extract(row['text'],truncated=False)
            if reference is None or answer!=reference:raise ValueError('Ejemplo aceptado no pasa el extractor')
            group_path=run/f'train-{round_id}-{i:04d}.json'
            group=json.loads(group_path.read_text(encoding='utf8'))
            matches=[(origin,j) for origin in ('samples','rationalizations')
                     for j,item in enumerate(group[origin])
                     if item['correct']==1 and item['text']==row['text']]
            if not matches:raise ValueError('Falta la respuesta original aceptada')
            origin,index=matches[0]
            candidates.append({'round':round_id,'position':position,'problem':i,'question':row['question'],
                               'reference':reference,'text':row['text'],
                               'origin':'primary' if origin=='samples' else 'rationalization',
                               'origin_index':index,'group_sha256':digest(group_path)})
        sources.append({'round':round_id,'training_sha256':digest(training),'adapter_sha256':completion['adapter_sha256'],
                        'examples':len(examples)})
    rng=random.Random(2027);n=min(50,len(candidates));indices=rng.sample(range(len(candidates)),n)
    selected=[candidates[i] for i in indices]
    output={'scope':'Selección previa de cadenas aceptadas train; revisión posterior por asistente, no anotación humana.',
            'selection_unit':'ocurrencia en el conjunto de ajuste por ronda; repeticiones entre rondas conservan su peso',
            'candidate_occurrences':len(candidates),'requested':50,'selected':n,'seed':2027,
            'protocol_sha256':digest(run/'protocol.json'),'source_sha256':digest(source),
            'code_sha256':digest(__file__),'sources':sources,'rows':selected}
    destination=Path(args.output);destination.parent.mkdir(parents=True,exist_ok=True)
    destination.write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
    print('Seleccionadas',n,'de',len(candidates),'ocurrencias aceptadas; pendiente revisión de razonamiento')

if __name__=='__main__':main()
