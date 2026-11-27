"""Fija el contrato pareado Countdown antes de ejecutar el STaR comparativo.

No calcula aciertos de test. Lee identidades y semillas de evaluaciones previas
y comprueba los 900 grupos de entrenamiento GRPO ya publicados.
"""
import argparse
from collections import Counter
import hashlib
import json
import math
from pathlib import Path

import countdown

REV='7ae557604adf67be50417f59c2c2f167def9a775'
MODEL_SHA='fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'
ADAPTER_SHA='e6042a5789a237b0d48ab7db53f5746cf21faa43f53c6068851b39c105b5f777'

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--grpo-run',required=True);ap.add_argument('--base-eval',required=True)
    ap.add_argument('--grpo-eval',required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
    run=Path(args.grpo_run);folders=[Path(args.base_eval),Path(args.grpo_eval)]
    protocol=json.loads((run/'protocol.json').read_text(encoding='utf8'))
    completed=json.loads((run/'completed.json').read_text(encoding='utf8'))
    if (protocol['revision'],protocol['model_sha256'],protocol['train_count'],protocol['steps'],protocol['group'])!=(REV,MODEL_SHA,300,900,8):
        raise ValueError('Protocolo GRPO incompatible')
    if completed['steps']!=900 or completed['adapter_sha256']!=ADAPTER_SHA or digest(run/'final/adapter_model.safetensors')!=ADAPTER_SHA:
        raise ValueError('Adaptador GRPO final incompatible')
    if protocol['countdown_sha256']!=digest(countdown.__file__):raise ValueError('Verificador Countdown distinto')
    train,test=countdown.make_tasks(300,200);groups={};output_tokens=0
    with (run/'rollouts.jsonl').open(encoding='utf8') as f:
        for line in f:
            row=json.loads(line);step=row['step'];task=row['task']
            if not 0<=step<900 or not 0<=task<300:raise ValueError('Identidad train fuera de rango')
            if row['numbers']!=train[task]['numbers'] or row['target']!=train[task]['target']:
                raise ValueError('Tarea train distinta')
            group=groups.setdefault(step,{'task':task,'samples':0})
            if group['task']!=task:raise ValueError('Tarea inconsistente dentro del grupo')
            group['samples']+=1;output_tokens+=row['tokens_out']
    if len(groups)!=900 or any(groups[i]['samples']!=8 for i in range(900)):
        raise ValueError('Los 900 grupos no tienen ocho respuestas')
    with (run/'profile.jsonl').open(encoding='utf8') as f:
        profile=[json.loads(line) for line in f if line.strip()]
    generated=[row for row in profile if row['stage']=='vllm_generate']
    if len(generated)!=900 or {row['step'] for row in generated}!=set(range(900)):
        raise ValueError('Tiempos de generación GRPO incompletos o duplicados')
    with (run/'runs.jsonl').open(encoding='utf8') as f:
        segments=[json.loads(line) for line in f if line.strip()]
    expected_step=0
    for segment in segments:
        if segment['from_step']!=expected_step or segment['to_step']<=expected_step or not math.isfinite(segment['seconds_wall']) or segment['seconds_wall']<0:
            raise ValueError('Tramos GRPO inconsistentes')
        expected_step=segment['to_step']
    if expected_step!=900:raise ValueError('Tramos GRPO incompletos')
    pass_distributions=[]
    for r in range(3):
        counts=Counter(groups[i]['task'] for i in range(r*300,(r+1)*300))
        if counts!=Counter({i:1 for i in range(300)}):raise ValueError('La distribución por pasada difiere')
        pass_distributions.append({'groups':300,'distinct_tasks':len(counts),'visits_per_task':1})
    eval_protocols=[json.loads((x/'protocol.json').read_text(encoding='utf8')) for x in folders]
    expected={'backend':'vllm','revision':REV,'model_sha256':MODEL_SHA,'count':200,'samples':256,
              'temperature':.8,'top_p':.9,'top_k':-1,'repetition_penalty':1.1,'max_tokens':256,
              'seed_rule':'4100000 + problem*1000 + group*8 + child_index (0..7)',
              'countdown_sha256':digest(countdown.__file__)}
    if any(any(p.get(k)!=v for k,v in expected.items()) for p in eval_protocols):raise ValueError('Evaluación incompatible')
    if eval_protocols[0]['adapter_sha256'] is not None or eval_protocols[1]['adapter_sha256']!=ADAPTER_SHA:
        raise ValueError('Evaluaciones no corresponden a base y GRPO final')
    if {k:v for k,v in eval_protocols[0].items() if k!='adapter_sha256'}!={k:v for k,v in eval_protocols[1].items() if k!='adapter_sha256'}:
        raise ValueError('Protocolos base y GRPO distintos')
    hashes=[]
    for folder in folders:
        dataset=[]
        for i,task in enumerate(test):
            path=folder/f'test-{i:04d}.json';row=json.loads(path.read_text(encoding='utf8'))
            if row['task']!=task or len(row['samples'])!=256:raise ValueError('Tareas test incompatibles')
            if any(s.get('sample_seed')!=4100000+i*1000+j for j,s in enumerate(row['samples'])):
                raise ValueError('Semilla de test incompatible')
            dataset.append(digest(path))
        hashes.append(dataset)
    files=Path(__file__).resolve().parents[1]/'l09'
    code={name:digest(files/name) for name in ('star_countdown.py','star_local.py','countdown.py')}
    if code['countdown.py']!=protocol['countdown_sha256']:raise ValueError('Versión de tareas distinta')
    result={'scope':'Contrato previo a STaR; no mide ni compara aciertos de test.',
       'model_revision':REV,'model_sha256':MODEL_SHA,'grpo_adapter_sha256':ADAPTER_SHA,
       'grpo_protocol_sha256':digest(run/'protocol.json'),'grpo_rollouts_sha256':digest(run/'rollouts.jsonl'),
       'grpo_profile_sha256':digest(run/'profile.jsonl'),
       'grpo_runs_sha256':digest(run/'runs.jsonl'),
       'star_code_sha256':code,'contract_code_sha256':digest(__file__),
       'train_tasks_sha256':hashlib.sha256(json.dumps(train,sort_keys=True,ensure_ascii=False).encode('utf8')).hexdigest(),
       'test_tasks_sha256':hashlib.sha256(json.dumps(test,sort_keys=True,ensure_ascii=False).encode('utf8')).hexdigest(),
       'grpo_train':{'passes':pass_distributions,'groups':900,'primary_samples':7200,'output_tokens':output_tokens,
                     'generation_wall_seconds':sum(x['seconds'] for x in generated),
                     'generation_timing_note':'Solo llamadas vllm_generate; excluye sincronización, gradiente y carga, bajo concurrencia.',
                     'training_wall_seconds':sum(x['seconds_wall'] for x in segments),
                     'training_timing_note':'Incluye generación, sincronización y actualizaciones; excluye carga y no se suma al tiempo de generación.',
                     'temperature':protocol['temperature'],'top_p':protocol['top_p'],'top_k':protocol['top_k'],
                     'repetition_penalty':protocol['repetition_penalty'],'training_seed':protocol['seed']},
       'star_train_planned':{'rounds':3,'problems_per_round':300,'samples_per_problem':8,'primary_samples':7200,
              'primary_seed_rule':'3100000 + round*10000 + problem','rationalization_seed_offset':4000000,
              'seed_provenance':'Una semilla Torch por lote de ocho, registrada en cada archivo; no se afirma una semilla independiente por hijo.',
              'extra_rationalizations':'una si ninguna respuesta del grupo acierta; máximo 900, se contabilizan aparte',
              'rationalization_prompt':'revela la expresión testigo correcta y solicita explicación; no comparar como muestra primaria',
              'temperature':.8,'top_p':.9,'top_k':0,'repetition_penalty':1.1,'max_new_tokens':256,
              'sft':'base reiniciada por ronda; LoRA r8 alpha16 dropout0.05 q_proj/v_proj, batch4, LR2e-4, una pasada'},
       'evaluation_plan':{'backend':'vllm','problems':200,'samples_per_problem':256,
              'seed_rule':expected['seed_rule'],'batch_problems':eval_protocols[1]['batch_problems'],
              'groups_per_call':eval_protocols[1]['groups_per_call'],'kv_cache_mib':eval_protocols[1]['kv_cache_mib'],
              'gpu_memory_utilization':eval_protocols[1]['gpu_memory_utilization'],'eager':eval_protocols[1]['eager'],
              'paired_on':'mismos 200 problemas y semillas por muestra; backends de entrenamiento y parámetros difieren',
              'base_protocol_sha256':digest(folders[0]/'protocol.json'),'grpo_protocol_sha256':digest(folders[1]/'protocol.json'),
              'base_and_grpo_test_sha256':hashes},
       'costs':'Registrar por separado tokens y muestras primarias, racionalizaciones, SFT y generación de test; igualdad de muestras no iguala cómputo.'}
    Path(args.output).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print('Contrato fijado: 7200 muestras primarias por método, test 200×256; STaR pendiente')

if __name__=='__main__':main()
