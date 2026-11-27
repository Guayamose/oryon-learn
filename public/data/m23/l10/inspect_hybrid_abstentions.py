"""Desglosa abstenciones guardadas sin cambiar el evaluador principal."""
import argparse,json
from collections import Counter
from pathlib import Path

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--data',required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
    data=json.loads(Path(args.data).read_text(encoding='utf8'));out={}
    for mode in ('sin_pensamiento','pensamiento_256','pensamiento_1024'):
        rows=data['samples'][mode];c=Counter()
        if len(rows)!=200:raise ValueError('Se esperan 200 problemas por condición')
        for r in rows:
            c['rows']+=1
            if r['correct'] is None:
                c['abstentions']+=1
                if r'\boxed' not in r['answer']:c['abstention_no_box']+=1
                else:c['abstention_box_present']+=1
                if r['answer_finish_reason']=='length':c['abstention_answer_limit']+=1
                if r['answer_finish_reason']=='length' and r'\boxed' not in r['answer']:c['abstention_limit_no_box']+=1
        out[mode]=dict(c)
    Path(args.output).write_text(json.dumps({'scope':'Desglose exploratorio; no cambia extracción, corrección ni métricas principales.','conditions':out},indent=2,ensure_ascii=False),encoding='utf8')
    print(json.dumps(out,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
