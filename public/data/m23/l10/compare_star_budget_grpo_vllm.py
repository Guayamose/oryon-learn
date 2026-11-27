"""Compara STaR y GRPO en Countdown después de completar ambas campañas."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import numpy as np
from transformers import AutoTokenizer

import countdown
from star_countdown_contract import digest
import star_countdown_budget_vllm as budget

REV='7ae557604adf67be50417f59c2c2f167def9a775'
MODEL_SHA='fdf756fa7fcbe7404d5c60e26bff1a0c8b8aa1f72ced49e7dd0210fe288fb7fe'
GRPO_SHA='e6042a5789a237b0d48ab7db53f5746cf21faa43f53c6068851b39c105b5f777'

def passk(n,c,k):
    return 1-math.comb(n-c,k)/math.comb(n,k) if n-c>=k else 1.

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--grpo-eval',required=True);ap.add_argument('--star-eval',required=True)
    ap.add_argument('--star-run',required=True);ap.add_argument('--grpo-run',required=True);ap.add_argument('--model-path',required=True)
    ap.add_argument('--star-audit',required=True);ap.add_argument('--planned-contract',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args()
    paths=[Path(args.grpo_eval),Path(args.star_eval)];run=Path(args.star_run);grpo_run=Path(args.grpo_run)
    p=[json.loads((folder/'protocol.json').read_text(encoding='utf8')) for folder in paths]
    contract=json.loads(Path(args.planned_contract).read_text(encoding='utf8'))
    audit=json.loads(Path(args.star_audit).read_text(encoding='utf8'))
    checked=budget.policy(run,3)
    if Path(args.model_path).name!=REV or digest(Path(args.model_path)/'model.safetensors')!=MODEL_SHA:raise ValueError('Base incorrecta')
    if (contract.get('model_revision'),contract.get('model_sha256'),contract.get('grpo_adapter_sha256'))!=(REV,MODEL_SHA,GRPO_SHA):
        raise ValueError('Contrato previo incompatible')
    sources=[('grpo_protocol_sha256','protocol.json'),('grpo_rollouts_sha256','rollouts.jsonl'),
             ('grpo_profile_sha256','profile.jsonl'),('grpo_runs_sha256','runs.jsonl')]
    if (contract.get('contract_code_sha256')!=digest(Path(__file__).with_name('prepare_star_grpo_contract.py')) or
        any(contract.get(key)!=digest(grpo_run/name) for key,name in sources)):
        raise ValueError('Trazas GRPO cambiaron desde el contrato previo')
    costs=audit.get('costs',{});rounds=audit.get('rounds',[])
    training=json.loads((run/'protocol.json').read_text(encoding='utf8'))
    if (contract['grpo_train']['primary_samples']!=7200 or audit.get('protocol_sha256')!=digest(run/'protocol.json') or
        audit.get('auditor_sha256')!=digest(Path(__file__).with_name('audit_star_budget.py')) or
        training.get('code_sha256')!=digest(Path(__file__).with_name('star_countdown_budget_vllm.py')) or
        training.get('countdown_sha256')!=digest(countdown.__file__) or
        costs.get('primary_train_samples',0)+costs.get('rationalizations',0)!=7200 or
        costs.get('internal_test_samples')!=6400 or len(rounds)!=3 or rounds[-1].get('policy')!=checked):
        raise ValueError('Campaña presupuestada incompatible')
    for r,item in enumerate(rounds):
        if item.get('round')!=r or item.get('training_sha256')!=digest(run/f'training-{r}.json') or item.get('policy_marker_sha256')!=digest(run/f'policy-{r+1}.json'):
            raise ValueError('Ejemplos o marcador cambiaron tras auditoría')
    for name,sha in audit.get('group_sha256',{}).items():
        if digest(run/name)!=sha:raise ValueError('Grupo STaR cambiado tras auditoría')
    if len(audit.get('group_sha256',{}))<800:raise ValueError('Grupos auditados incompletos')
    required=['backend','revision','model_sha256','model_files_sha256','count','samples','temperature','top_p','top_k',
              'repetition_penalty','max_tokens','seed_rule','countdown_sha256','torch','vllm','batch_problems',
              'groups_per_call','gpu_memory_utilization','kv_cache_mib','eager','tokens_out_convention',
              'hardware','enable_lora','max_lora_rank']
    if any(k not in p[0] or k not in p[1] or p[0][k]!=p[1][k] for k in required):raise ValueError('Protocolos de test diferentes')
    if any(digest(Path(args.model_path)/name)!=sha for name,sha in p[0]['model_files_sha256'].items()):
        raise ValueError('Snapshot o tokenizador distintos a la evaluación')
    if (p[0]['backend'],p[0]['revision'],p[0]['model_sha256'],p[0]['count'],p[0]['samples'],p[0]['adapter_sha256'])!=(
            'vllm',REV,MODEL_SHA,200,256,GRPO_SHA):raise ValueError('No es evaluación final GRPO')
    if p[0]['countdown_sha256']!=digest(countdown.__file__) or p[1]['adapter_sha256']!=checked['adapter_sha256']:
        raise ValueError('Verificador o política STaR diferentes')
    l11=Path(__file__).resolve().parents[1]/'l11'/'evaluate_countdown_vllm.py'
    if p[0]['code_sha256']!=digest(l11):raise ValueError('Código GRPO diferente')
    if checked['source']=='base':
        if checked['adapter_sha256'] is not None or p[1]['code_sha256']!=digest(l11):
            raise ValueError('No coincide la evaluación histórica de la base')
    else:
        if (p[1]['code_sha256']!=digest(Path(__file__).with_name('evaluate_star_budget_vllm.py')) or
            p[1].get('star_training_protocol_sha256')!=digest(run/'protocol.json') or
            p[1].get('star_training_audit_sha256')!=digest(args.star_audit) or
            p[1].get('star_contract_code_sha256')!=digest(Path(__file__).with_name('star_countdown_budget_vllm.py')) or
            p[1].get('star_policy_marker_sha256')!=digest(run/'policy-3.json')):
            raise ValueError('Procedencia del adaptador STaR incompatible')
    if contract['evaluation_plan']['grpo_protocol_sha256']!=digest(paths[0]/'protocol.json'):
        raise ValueError('El protocolo GRPO ya no coincide con el fijado')
    _,tasks=countdown.make_tasks(300,200);runs=[];file_hashes=[]
    tok=AutoTokenizer.from_pretrained(args.model_path,local_files_only=True)
    for folder in paths:
        rows=[];hashes=[];test_seconds=0.;tokens=0;formats=0;truncated=0
        for i,task in enumerate(tasks):
            prompt_ids=tok.apply_chat_template([{'role':'user','content':countdown.question(task)}],add_generation_prompt=True,tokenize=True,return_dict=True)['input_ids']
            path=folder/f'test-{i:04d}.json';row=json.loads(path.read_text(encoding='utf8'))
            if row.get('task')!=task or len(row.get('samples',[]))!=256:raise ValueError('Tarea test incompatible')
            joined=[]
            for g in range(32):
                group_path=folder/f'group-{i:04d}-{g:02d}.json';group=json.loads(group_path.read_text(encoding='utf8'))
                if group.get('task')!=task or group.get('group')!=g or len(group.get('samples',[]))!=8:
                    raise ValueError('Grupo test incompleto')
                elapsed=group.get('shared_batch_seconds');width=group.get('batch_groups')
                if not isinstance(elapsed,(int,float)) or not math.isfinite(elapsed) or elapsed<0 or type(width)!=int or width<1:
                    raise ValueError('Tiempo de grupo test inválido')
                test_seconds+=elapsed/width;joined.extend(group['samples']);hashes.append(digest(group_path))
            if joined!=row['samples']:raise ValueError('Grupo y archivo test no coinciden')
            count=0
            for j,sample in enumerate(row['samples']):
                if sample.get('sample_seed')!=4100000+i*1000+j:raise ValueError('Semilla test incompatible')
                token_ids=sample.get('token_ids')
                if not isinstance(token_ids,list) or len(token_ids)!=sample.get('tokens_out') or any(type(x)!=int for x in token_ids):
                    raise ValueError('Tokens de test incompatibles')
                if sample.get('tokens_in')!=len(prompt_ids) or sample.get('finish_reason') not in ('stop','length') or sample.get('truncated')!=(sample['finish_reason']=='length'):
                    raise ValueError('Prompt o final de test incompatibles')
                if i%25==0 and j<8 and tok.decode(token_ids,skip_special_tokens=True)!=sample['text']:
                    raise ValueError('Texto y tokens no coinciden en la muestra auditada')
                checked_reward=countdown.rewards(sample['text'],task['numbers'],task['target'])
                if any(sample.get(k)!=checked_reward[k] for k in ('correct','format','value')):
                    raise ValueError('Verificación de test distinta')
                if not isinstance(sample.get('truncated'),bool):raise ValueError('Truncación desconocida')
                count+=sample['correct'];formats+=sample['format'];truncated+=sample['truncated'];tokens+=sample['tokens_out']
            rows.append(count);hashes.append(digest(path))
        runs.append({'correct_counts':rows,'test_output_tokens':tokens,'format_rate':formats/51200,
                     'truncation_rate':truncated/51200,'test_generation_wall_seconds':test_seconds})
        file_hashes.append(hashes)
    draws=np.random.default_rng(73).integers(0,200,size=(2000,200));curve=[]
    for k in (1,8,16,256):
        a=np.array([passk(256,c,k) for c in runs[0]['correct_counts']]);b=np.array([passk(256,c,k) for c in runs[1]['correct_counts']])
        diff=b[draws].mean(axis=1)-a[draws].mean(axis=1);ordered=np.sort(diff)
        curve.append({'k':k,'grpo':float(a.mean()),'star':float(b.mean()),'star_minus_grpo':float((b-a).mean()),
                      'paired_bootstrap_95':[float(ordered[49]),float(ordered[1949])]})
    output={'scope':'Contraste pareado de 200 tareas; no demuestra causalidad ni igualdad de cómputo.',
            'curve':curve,'training':{'grpo':contract['grpo_train'],'star':audit['costs'],
                  'star_timing_note':audit.get('timing_note'),
                  'note':'7200 muestras train por método: en STaR incluye racionalizaciones; SFT y evaluación se contabilizan aparte. El ejemplo de formato se usó solo en generación train.'},
            'star_policy':checked,'test':{'grpo':{k:v for k,v in runs[0].items() if k!='correct_counts'},
                    'star':{k:v for k,v in runs[1].items() if k!='correct_counts'},
                    'note':'Los tiempos dividen el tiempo compartido entre los grupos guardados de cada llamada; excluyen carga y trabajo incompleto descartado.'},
            'grpo_protocol_sha256':digest(paths[0]/'protocol.json'),'star_protocol_sha256':digest(paths[1]/'protocol.json'),
            'star_audit_sha256':digest(args.star_audit),'planned_contract_sha256':digest(args.planned_contract),
            'comparison_code_sha256':digest(__file__),'group_and_test_sha256':file_hashes}
    Path(args.output).write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
    print('Comparación pareada 200 × 256 terminada')

if __name__=='__main__':main()
