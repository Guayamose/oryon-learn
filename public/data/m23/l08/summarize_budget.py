"""Resumen pareado por problema de las cinco condiciones budget forcing."""
import argparse
import json
from pathlib import Path
import random

CONDITIONS=('cap256','cap512','cap1024','wait1','wait2')

def interval(values, seed=73, replicas=2000):
    rng=random.Random(seed)
    draws=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(replicas))
    return [draws[int(.025*replicas)],draws[int(.975*replicas)-1]]

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--traces',required=True);ap.add_argument('--output',required=True)
    ap.add_argument('--count',type=int,default=200);args=ap.parse_args();folder=Path(args.traces)
    rows={condition:[json.loads((folder/f'{i:03d}-{condition}.json').read_text(encoding='utf8')) for i in range(args.count)] for condition in CONDITIONS}
    if any(row['problem']!=i or row['condition']!=condition for condition,group in rows.items() for i,row in enumerate(group)):
        raise ValueError('Filas incompatibles')
    base=[int(row['correct'] is True) for row in rows['cap1024']]
    summary={}
    for condition,group in rows.items():
        values=[int(row['correct'] is True) for row in group]
        known=[row for row in group if row['correct'] is not None]
        delta=[a-b for a,b in zip(values,base)]
        summary[condition]={'n':len(group),'correct':sum(values),'abstentions':len(group)-len(known),
            'accuracy_all':sum(values)/len(values),'accuracy_parsed':sum(row['correct'] is True for row in known)/len(known) if known else None,
            'bootstrap_95':interval(values),'difference_vs_cap1024':sum(delta)/len(delta),'difference_bootstrap_95':interval(delta),
            'mean_thought_tokens':sum(row['thought_tokens'] for row in group)/len(group),
            'mean_answer_tokens':sum(row['answer_tokens'] for row in group)/len(group),
            'mean_injected_tokens':sum(row['injected_tokens'] for row in group)/len(group),
            'forced_close':sum(row['forced_close'] for row in group),
            'actual_waits':sum(row['injected_waits'] for row in group)}
    Path(args.output).write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
    print(json.dumps(summary,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
