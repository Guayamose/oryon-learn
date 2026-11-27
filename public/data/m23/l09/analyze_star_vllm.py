"""Resume diversidad textual y sesgo de selección en una campaña auditada."""
import argparse
from collections import Counter
import json
from pathlib import Path
import random

import star_local as star

def interval(values):
    rng=random.Random(73);draws=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(2000))
    return {'mean':sum(values)/len(values),'bootstrap_95':[draws[49],draws[1949]]}

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--audit',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args();root=Path(args.run)
    protocol=json.loads((root/'protocol.json').read_text(encoding='utf8'))
    audit=json.loads(Path(args.audit).read_text(encoding='utf8'))
    if (protocol.get('family')!='gsm8k' or protocol.get('pilot') is not False or protocol.get('backend')!='vllm' or
        audit.get('protocol_sha256')!=star.digest(root/'protocol.json') or len(audit.get('group_sha256',{}))!=1700 or
        audit.get('auditor_sha256')!=star.digest(Path(__file__).with_name('audit_star_gsm8k_vllm.py'))):
        raise ValueError('Campaña o auditoría incompatibles')
    for name,sha in audit['group_sha256'].items():
        if star.digest(root/name)!=sha:raise ValueError('Grupo modificado tras auditoría')
    curves=[];bias=[]
    for r in range(4):
        rows=[json.loads((root/f'test-{r}-{i:04d}.json').read_text(encoding='utf8')) for i in range(200)]
        summaries=json.loads((root/f'summary-{r}.json').read_text(encoding='utf8'))
        if audit['summary_sha256'].get(str(r))!=star.digest(root/f'summary-{r}.json'):raise ValueError('Resumen modificado')
        unique=[len({' '.join(x['text'].lower().split()) for x in row['samples']})/8 for row in rows]
        distinct_answers=[len({x['answer'] for x in row['samples'] if x['answer'] is not None}) for row in rows]
        curves.append({'round':r,'pass1':summaries['pass1'],'pass8':summaries['pass8'],
                       'unique_text_fraction':interval(unique),'distinct_extracted_answers':interval(distinct_answers),
                       'unknown':summaries['unknown']})
        if r==3:continue
        training=json.loads((root/f'training-{r}.json').read_text(encoding='utf8'))
        by_problem=Counter(x['problem'] for x in training)
        strata={name:{'problems':0,'represented':0,'selected_examples':0,'primary_accepted':0,'rationalizations':0}
                for name in ('0','1-2','3-5','6-8')}
        for i in range(300):
            row=json.loads((root/f'train-{r}-{i:04d}.json').read_text(encoding='utf8'))
            n=sum(x['correct']==1 for x in row['samples']);name='0' if n==0 else '1-2' if n<=2 else '3-5' if n<=5 else '6-8'
            group=strata[name];group['problems']+=1;group['represented']+=int(by_problem[i]>0)
            group['selected_examples']+=by_problem[i];group['primary_accepted']+=n
            group['rationalizations']+=len(row['rationalizations'])
        bias.append({'round':r,'strata_by_primary_correct_of_eight':strata,'total_selected':len(training)})
    result={'scope':'Diversidad por coincidencia textual tras normalizar espacios y minúsculas; no mide diversidad semántica.',
            'curves':curves,'train_selection':bias,'problems_test':200,'problems_train':300,'samples_per_problem':8,
            'audit_sha256':star.digest(args.audit),'protocol_sha256':star.digest(root/'protocol.json'),
            'analysis_code_sha256':star.digest(__file__)}
    out=Path(args.output);out.parent.mkdir(parents=True,exist_ok=True)
    out.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
    print('Diversidad y selección resumidas para cuatro evaluaciones y tres rondas')

if __name__=='__main__':main()
