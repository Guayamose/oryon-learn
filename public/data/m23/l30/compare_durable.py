"""Compara evaluaciones durables SFT/GRPO de la misma base y partición."""
import argparse
import hashlib
import json
from pathlib import Path
from evaluate_sft import compare


def compare_results(sft,grpo):
    a=sft['metadata'];b=grpo['metadata']
    if (a['protocol'],b['protocol'])!=('sft05-eval-durable-v1','grpo05-eval-durable-v1'):
        raise ValueError('protocolos distintos')
    directory=Path(__file__).resolve().parent
    for metadata,name in ((a,'evaluate_sft_resumable.py'),(b,'evaluate_grpo_resumable.py')):
        if metadata['evaluator_sha256']!=hashlib.sha256((directory/name).read_bytes()).hexdigest():
            raise ValueError('código evaluador distinto')
    if any(a[key]!=b[key] for key in ('model','revision','input_sha256','generation')):
        raise ValueError('modelo, corpus o generación distintos')
    if b.get('evaluation_dtype')!='bfloat16' or b.get('training_dtype')!='float32':
        raise ValueError('precisiones distintas de las declaradas')
    paired=compare(sft['adapted'],grpo['adapted'])
    base=compare(sft['base'],grpo['base'])
    same_text=sum(x['trace']['messages']==y['trace']['messages'] for x,y in zip(sft['base'],grpo['base']))
    return {'model':a['model'],'revision':a['revision'],'input_sha256':a['input_sha256'],
            'comparison':'GRPO menos SFT sobre las mismas tareas', 'paired':paired,
            'base_repetitions':{'paired':base,'identical_message_sequences':same_text},
            'precision':'evaluación BF16 en ambos; entrenamiento GRPO FP32 sin TF32',
            'limitation':'una familia sintética de suma, un entrenamiento por método; '
                         'comparación no demuestra generalidad ni causalidad para otros entornos'}


if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--sft',required=True);p.add_argument('--grpo',required=True)
    p.add_argument('--output',required=True);args=p.parse_args()
    sft_raw=Path(args.sft).read_bytes();grpo_raw=Path(args.grpo).read_bytes()
    result=compare_results(json.loads(sft_raw),json.loads(grpo_raw))
    result.update(sft_sha256=hashlib.sha256(sft_raw).hexdigest(),grpo_sha256=hashlib.sha256(grpo_raw).hexdigest())
    out=Path(args.output)
    if out.exists():raise ValueError('refusing to overwrite')
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(json.dumps(result,ensure_ascii=False))
