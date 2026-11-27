"""Audita STaR Countdown completo y registra costes, sin calcular aciertos test."""
import argparse
import json
import math
from pathlib import Path

import countdown
from star_countdown_contract import validate_adapter,digest

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--model-path',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args()
    root=Path(args.run);train,test=countdown.make_tasks(300,200)
    adapters=[validate_adapter(root,r,args.model_path) for r in (1,2,3)]
    protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    is_vllm=protocol.get('backend')=='vllm'
    if is_vllm:
        import star_vllm_phases as prospective
        from transformers import AutoTokenizer
        tok=AutoTokenizer.from_pretrained(args.model_path,local_files_only=True)
    costs={'train_primary_samples':0,'train_primary_tokens_out':0,'rationalization_samples':0,
           'rationalization_tokens_out':0,'generation_train_seconds':0.,'rationalization_seconds':0.,
           'test_internal_samples':0,'test_internal_tokens_out':0,'test_internal_seconds':0.,
           'sft_seconds':sum(x['training_seconds'] for x in adapters)}
    hashes=[];rounds=[]
    for round_id in range(4):
        for i,task in enumerate(test):
            path=root/f'test-{round_id}-{i:04d}.json';row=json.loads(path.read_text(encoding='utf8'))
            seed=(prospective.seed_for('countdown',round_id,'test',i) if is_vllm
                  else 3100000+round_id*10000+i+500000)
            if is_vllm:prospective.validate_group(row,'countdown',task,round_id,'test',i,tok)
            if (row.get('task')!=task or len(row.get('samples',[]))!=8 or row.get('rationalizations')!=[] or
                row.get('batch_seed')!=seed or row.get('rationalization_seed') is not None):
                raise ValueError('Evaluación STaR interna incompleta o con tareas distintas')
            if not isinstance(row.get('seconds'),(int,float)) or not math.isfinite(row['seconds']) or row['seconds']<0:
                raise ValueError('Tiempo de test inválido')
            for s in row['samples']:
                if not isinstance(s.get('tokens_out'),int) or s['tokens_out']<0:raise ValueError('Tokens test inválidos')
                costs['test_internal_samples']+=1;costs['test_internal_tokens_out']+=s['tokens_out']
            costs['test_internal_seconds']+=row['seconds'];hashes.append(digest(path))
        if round_id==3:continue
        reconstructed=[];rational_count=0
        for i,task in enumerate(train):
            path=root/f'train-{round_id}-{i:04d}.json';row=json.loads(path.read_text(encoding='utf8'))
            samples=row.get('samples',[]);rational=row.get('rationalizations',[])
            seed=(prospective.seed_for('countdown',round_id,'train',i) if is_vllm else 3100000+round_id*10000+i)
            if is_vllm:prospective.validate_group(row,'countdown',task,round_id,'train',i,tok)
            if (row.get('task')!=task or len(samples)!=8 or len(rational) not in (0,1) or
                row.get('batch_seed')!=seed or row.get('rationalization_seed')!=(seed+4000000 if rational else None)):
                raise ValueError('Grupo train incompatible')
            for field in ('seconds','rationalization_seconds'):
                if not isinstance(row.get(field),(int,float)) or not math.isfinite(row[field]) or row[field]<0:
                    raise ValueError('Tiempo train inválido')
            seen=set()
            for sample in samples+rational:
                if not isinstance(sample.get('text'),str) or not isinstance(sample.get('tokens_out'),int) or sample['tokens_out']<0:
                    raise ValueError('Muestra train inválida')
                checked=countdown.rewards(sample['text'],task['numbers'],task['target'])
                if any(sample.get(k)!=checked[k] for k in ('correct','format','value')):
                    raise ValueError('Verificación de muestra train distinta')
            if bool(rational)!=(not any(x['correct'] for x in samples)):raise ValueError('Disparador de racionalización inconsistente')
            for sample in samples+rational:
                key=' '.join(sample['text'].lower().split())
                if not sample['correct'] or key in seen:continue
                seen.add(key);reconstructed.append({'problem':i,'question':countdown.question(task),'text':sample['text']})
                if len(seen)==2:break
            costs['train_primary_samples']+=8
            costs['train_primary_tokens_out']+=sum(s['tokens_out'] for s in samples)
            costs['rationalization_samples']+=len(rational)
            costs['rationalization_tokens_out']+=sum(s['tokens_out'] for s in rational)
            costs['generation_train_seconds']+=row['seconds']
            costs['rationalization_seconds']+=row['rationalization_seconds']
            rational_count+=len(rational);hashes.append(digest(path))
        examples=json.loads((root/f'training-{round_id}.json').read_text(encoding='utf8'))
        if examples!=reconstructed:raise ValueError('Deduplicación o selección de ejemplos no coincide')
        rounds.append({'round':round_id,'train_groups':300,'primary_samples':2400,
                       'rationalizations':rational_count,'sft_examples':len(examples)})
    if costs['train_primary_samples']!=7200 or costs['test_internal_samples']!=6400:
        raise ValueError('Conteos distintos a las tres rondas y cuatro evaluaciones')
    timings=[]
    if is_vllm:
        for path in sorted((root/'phase-timings').glob('*.json')):
            row=json.loads(path.read_text(encoding='utf8'))
            if (row.get('action') not in ('generate-round','train') or not isinstance(row.get('wall_seconds'),(int,float)) or
                not math.isfinite(row['wall_seconds']) or row['wall_seconds']<0 or not isinstance(row.get('completed'),bool)):
                raise ValueError('Tiempo de fase inválido')
            timings.append({'file':path.name,'sha256':digest(path),**row})
        expected={('generate-round',r) for r in range(4)}|{('train',r) for r in range(3)}
        if not expected.issubset({(x['action'],x['round']) for x in timings if x['completed']}):
            raise ValueError('Faltan tiempos de fases completas')
    output={'scope':'Auditoría de identidad, cómputo y selección; no calcula métricas de acierto en test.',
            'rounds':rounds,'costs':costs,'adapters':adapters,'group_file_sha256':hashes,
            'protocol_sha256':digest(root/'protocol.json'),'audit_code_sha256':digest(__file__),
            'backend':'vllm' if is_vllm else 'transformers',
            'recorded_phase_wall_seconds':sum(x['wall_seconds'] for x in timings) if is_vllm else None,
            'phase_timings':timings,'timing_note':'Pared incluye carga y CPU; se solapa con otros costes y una interrupción forzada puede no registrarse.',
            'notes':'Racionalizaciones incluyen el testigo correcto; cada archivo registra la semilla de su lote. Costes de pared bajo concurrencia; evaluación vLLM pareada aparte.'}
    Path(args.output).write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
    print('STaR Countdown auditado: 7200 intentos primarios y 6400 muestras de evaluación interna')

if __name__=='__main__':main()
