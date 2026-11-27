"""pass@k pareado por problema para dos campañas de Countdown de tamaño fijo."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import numpy as np

def read_run(folder):
    root=Path(folder);p=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    if p['count']!=200 or p['samples']!=256:raise ValueError('Se requieren 200 problemas y 256 muestras por modelo')
    rows=[json.loads((root/f'test-{i:04d}.json').read_text(encoding='utf8')) for i in range(200)]
    if any(len(x['samples'])!=256 for x in rows):raise ValueError('Campaña incompleta')
    if any(s.get('correct') not in (0,1) or s.get('format') not in (0,1)
           or not isinstance(s.get('tokens_in'),int) or not isinstance(s.get('tokens_out'),int)
           or not isinstance(s.get('truncated'),bool) for row in rows for s in row['samples']):
        raise ValueError('Formato de muestra o métrica inválido')
    if p.get('backend')=='vllm':
        rule='4100000 + problem*1000 + group*8 + child_index (0..7)'
        if p.get('seed_rule')!=rule:raise ValueError('El protocolo vLLM no usa semillas distintas por hijo')
        for problem,row in enumerate(rows):
            for index,sample in enumerate(row['samples']):
                ids=sample.get('token_ids')
                if sample.get('sample_seed')!=4100000+problem*1000+index or not isinstance(ids,list) or len(ids)!=sample['tokens_out'] or any(not isinstance(t,int) for t in ids):
                    raise ValueError('Semilla o IDs de muestra incompatibles')
    return p,rows

def costs(rows):
    samples=[s for row in rows for s in row['samples']];n=len(samples)
    return {'samples':n,'format_rate':sum(s['format'] for s in samples)/n,
            'truncation_rate':sum(s['truncated'] for s in samples)/n,
            'mean_input_tokens':sum(s['tokens_in'] for s in samples)/n,
            'mean_output_tokens':sum(s['tokens_out'] for s in samples)/n}

def passk(n,c,k):
    if not 0<=c<=n or not 1<=k<=n:raise ValueError('Parámetros inválidos')
    return 1-math.comb(n-c,k)/math.comb(n,k) if n-c>=k else 1.

def curve(left,right,indices,start,ks):
    n=256-start;result=[]
    # Reutilizar los mismos índices emparejados a lo largo de toda la curva
    # conserva la correlación entre k y evita millones de sorteos Python.
    draws=np.random.default_rng(73).integers(0,len(indices),size=(2000,len(indices)))
    counts_a=[sum(x['correct'] for x in left[i]['samples'][start:]) for i in indices]
    counts_b=[sum(x['correct'] for x in right[i]['samples'][start:]) for i in indices]
    for k in ks:
        a=np.array([passk(n,c,k) for c in counts_a])
        b=np.array([passk(n,c,k) for c in counts_b])
        ba=a[draws].mean(axis=1);bb=b[draws].mean(axis=1);bd=bb-ba
        ci=lambda values:[float(x) for x in np.sort(values)[[49,1949]]]
        result.append({'k':k,'base':float(a.mean()),'trained':float(b.mean()),
                       'base_ci':ci(ba),'trained_ci':ci(bb),'difference_ci':ci(bd)})
    crossing=None
    for prev,now in zip(result,result[1:]):
        d0=prev['trained']-prev['base'];d1=now['trained']-now['base']
        if d0*d1<0:
            crossing=[prev['k'],now['k']];break
    return {'problems':len(indices),'samples_per_problem':n,'curve':result,'crossing_interval':crossing}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--base',required=True);ap.add_argument('--trained',required=True);ap.add_argument('--output',required=True)
    args=ap.parse_args();p,a=read_run(args.base);q,b=read_run(args.trained)
    if p.get('backend','transformers')!=q.get('backend','transformers'):raise ValueError('Los backends difieren')
    comparable=['revision','model_sha256','count','samples','temperature','top_p','top_k','repetition_penalty','max_tokens','seed_rule',
                'code_sha256','countdown_sha256','torch']
    if p.get('backend')=='vllm':
        comparable+=['model_files_sha256','vllm','batch_problems','groups_per_call','gpu_memory_utilization','kv_cache_mib','eager','tokens_out_convention','hardware','enable_lora','max_lora_rank']
    else:comparable+=['sampling_sha256','model_helper_sha256']
    if any(k not in p or k not in q or p[k]!=q[k] for k in comparable):raise ValueError('Los protocolos de generación difieren')
    if p.get('adapter_sha256') is not None or not q.get('adapter_sha256'):raise ValueError('Se requiere base sin adaptador y política entrenada identificada')
    if any(x['task']!=y['task'] for x,y in zip(a,b)):raise ValueError('Problemas no pareados')
    easy=[i for i,row in enumerate(a) if sum(s['correct'] for s in row['samples'][:16])>=4]
    hard=[i for i in range(200) if i not in set(easy)]
    result={'all':curve(a,b,list(range(200)),0,list(range(1,257))),
            'costs':{'base':costs(a),'trained':costs(b)},
            'partition_rule':'al menos 4 aciertos de las primeras 16 muestras base; curvas por grupo usan las 240 restantes',
            'base_protocol_sha256':hashlib.sha256((Path(args.base)/'protocol.json').read_bytes()).hexdigest(),
            'trained_protocol_sha256':hashlib.sha256((Path(args.trained)/'protocol.json').read_bytes()).hexdigest()}
    for name,indices in [('easy',easy),('hard',hard)]:
        result[name]=curve(a,b,indices,16,list(range(1,241))) if indices else None
    Path(args.output).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print('cruce global',result['all']['crossing_interval'],'fáciles/difíciles',len(easy),len(hard),flush=True)

if __name__=='__main__':main()
