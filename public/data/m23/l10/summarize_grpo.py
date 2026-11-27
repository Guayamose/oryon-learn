"""Resume generaciones GRPO sin confundir recompensas ni reanudaciones."""
import argparse
from collections import defaultdict
import json
from pathlib import Path

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--eval',action='append',default=[],help='paso=directorio de evaluación completa')
    args=ap.parse_args();root=Path(args.run)
    protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    completed=json.loads((root/'completed.json').read_text(encoding='utf8'))
    if completed['steps']!=protocol['steps']:raise ValueError('Entrenamiento incompleto')
    history=json.loads((root/'history.json').read_text(encoding='utf8'))
    with (root/'rollouts.jsonl').open(encoding='utf8') as f:rows=[json.loads(line) for line in f if line.strip()]
    groups=defaultdict(list)
    for row in rows:groups[(row['step'],row['task'])].append(row)
    if any(len(group)!=protocol['group'] for group in groups.values()):
        raise ValueError('Grupo incompleto o repetido; audita los registros tras reanudar antes de resumir')
    if len(groups)!=protocol['steps']:raise ValueError('Cantidad de grupos distinta de los pasos del protocolo')
    points=[]
    for (step,task),group in sorted(groups.items()):
        correctness=[x['correct'] for x in group];formats=[x['format'] for x in group]
        rewards=[c+.1*f for c,f in zip(correctness,formats)]
        points.append({'step':step,'task':task,'accuracy':sum(correctness)/len(group),
            'format_progress':sum(formats)/len(group),
            'strict_format_rate':sum(x['strict_format'] for x in group)/len(group),
            'strict_accuracy':sum(x['strict_correct'] for x in group)/len(group),
            'reward_mean':sum(rewards)/len(group),
            'constant_reward':len(set(rewards))==1,
            'distinct_responses':len({' '.join(x['text'].lower().split()) for x in group}),
            'mean_tokens':sum(x['tokens_out'] for x in group)/len(group),
            'truncated':sum(x['truncated'] for x in group),
            'sample_text':group[0]['text']})
    evals={}
    for item in args.eval:
        step_text,folder=item.split('=',1);step=int(step_text);folder=Path(folder)
        if step<0 or step>protocol['steps'] or str(step) in evals:raise ValueError('Paso de evaluación inválido o duplicado')
        ep=json.loads((folder/'protocol.json').read_text(encoding='utf8'))
        if ep['count']!=200 or ep['samples']<16 or ep['model_sha256']!=protocol['model_sha256']:
            raise ValueError('Evaluación incompleta o de otra base')
        expected=None if step==0 else json.loads((root/'trainer'/f'checkpoint-{step}'/'complete.json').read_text(encoding='utf8'))['sha256']['adapter_model.safetensors']
        if ep['adapter_sha256']!=expected:raise ValueError('Evaluación de otro adaptador')
        es=json.loads((folder/'summary.json').read_text(encoding='utf8'))
        evals[str(step)]={'pass1':es['1'],'pass16':es['16']}
    summary={'groups':len(points),'responses':len(rows),
             'constant_reward_groups':sum(x['constant_reward'] for x in points),
             'points':points,'trainer_history':history,'heldout_evaluations':evals,
             'warning':'Los grupos constantes no aportan ventaja relativa de recompensa; un término KL puede seguir contribuyendo. La diversidad textual no mide capacidades.'}
    Path(args.output).write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
    print('grupos',len(points),'respuestas',len(rows),'grupos constantes',summary['constant_reward_groups'])

if __name__=='__main__':main()
