"""Prepara figura solo de una búsqueda completa y con pesos fijados."""
import json
import math
from pathlib import Path
import sys

HASHES={
 'qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf':'dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
 'qwen2.5-7b-instruct-q4_k_m-00002-of-00002.gguf':'539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a'}


def build(lines):
    if len(lines)!=42:raise ValueError('40 steps plus configuration and final result required')
    config=lines[0];steps=lines[1:-1];final=lines[-1]
    if config.get('type')!='config' or config.get('steps')!=40 or config.get('islands') not in (2,4):
        raise ValueError('unexpected configuration')
    if (config.get('train_seed'),config.get('validation_seed'))!=(3101,3102):raise ValueError('unexpected split')
    if config.get('model',{}).get('sha256')!=HASHES:raise ValueError('unexpected model hashes')
    if final.get('type')!='final' or any(row.get('type')!='step' or row.get('step')!=i for i,row in enumerate(steps)):
        raise ValueError('incomplete or unordered trace')
    baseline=config.get('baseline_scores')
    if not isinstance(baseline,list) or not baseline or any(not isinstance(x,(int,float)) or not math.isfinite(x) for x in baseline):
        raise ValueError('invalid baseline')
    best=min(baseline);curve=[]
    for row in steps:
        score=row.get('train_bins')
        if score is not None:
            if not isinstance(score,(int,float)) or not math.isfinite(score):raise ValueError('invalid score')
            best=min(best,score)
        curve.append(best)
    if not math.isclose(best,final['train_bins'],abs_tol=1e-9):raise ValueError('final score inconsistent')
    return {'config':config,'curve':curve,'steps':steps,'final':final,
            'limitation':'40 proposals on 20 synthetic sequences; validation is reserved until final selection'}


def build_many(runs):
    required={(2,'weighted',.2),(2,'weighted',1.0),(4,'weighted',.2),(4,'weighted',1.0),(4,'best',.5)}
    results=[build(lines) for lines in runs]
    keys={(r['config']['islands'],r['config']['selection'],r['config']['temperature']) for r in results}
    if len(results)!=len(required) or keys!=required:raise ValueError('five distinct search conditions required')
    first=results[0]['config']
    if any(r['config'].get('seed')!=31 or r['config'].get('model')!=first.get('model') or
           r['config'].get('seeds')!=first.get('seeds') or r['config']['baseline_scores']!=first['baseline_scores']
           for r in results):raise ValueError('search conditions are not comparable')
    return {'runs':results,'limitation':'five runs, same model and task seeds; no variation across generation seeds'}


if __name__=='__main__':
    if len(sys.argv)!=7:raise SystemExit('usage: build_evolution_figure.py run1.jsonl run2.jsonl run3.jsonl run4.jsonl run5.jsonl output.json')
    output=Path(sys.argv[6])
    if output.exists():raise ValueError('refusing to overwrite figure data')
    runs=[[json.loads(line) for line in Path(path).read_text(encoding='utf8').splitlines()] for path in sys.argv[1:6]]
    output.write_text(json.dumps(build_many(runs),ensure_ascii=False,indent=2),encoding='utf8')
