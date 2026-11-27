"""Extrae 50 soluciones MATH de phase2_test con primer error humano identificable."""
import argparse
import hashlib
import json
from pathlib import Path

EXPECTED='6b172efa884ac8341a946dd82e06947c135b7254109fb3f7aa907c715d98aaad'

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--input',required=True)
    ap.add_argument('--output',required=True)
    args=ap.parse_args()
    source=Path(args.input).read_bytes()
    if hashlib.sha256(source).hexdigest()!=EXPECTED: raise ValueError('Archivo PRM800K inesperado')
    result=[]; seen=set()
    for line in source.decode('utf8').splitlines():
        row=json.loads(line); q=row['question']; problem=q['problem']
        if problem in seen or row['is_quality_control_question'] or row['is_initial_screening_question']:
            continue
        steps=q['pre_generated_steps']; labels=row['label']['steps']; first=None; acceptable=True
        for i,label in enumerate(labels):
            if i>=len(steps): acceptable=False; break
            # El anotador puede no elegir una continuación cuando encuentra un
            # error; se busca la propuesta original entre las alternativas.
            matches=[c for c in label['completions'] if c['text'].strip()==steps[i].strip()]
            if len(matches)!=1 or matches[0].get('flagged'):
                acceptable=False; break
            completion=matches[0]
            rating=completion.get('rating')
            if rating not in (-1,0,1): acceptable=False; break
            if rating==-1:
                first=i
                break
        # Excluir el primer paso evita una búsqueda de localización trivial.
        if not acceptable or first is None or first==0 or len(steps)<=first+1:
            continue
        seen.add(problem)
        result.append({'question':problem,'steps':steps,'first_error':first})
        if len(result)==50: break
    if len(result)!=50: raise ValueError('No se encontraron 50 soluciones elegibles')
    Path(args.output).write_text(json.dumps(result,indent=2,ensure_ascii=False),encoding='utf8')
    print('Soluciones',len(result),'problemas distintos',len(seen),
          'primer paso erróneo, índice medio',sum(x['first_error'] for x in result)/len(result))

if __name__=='__main__': main()
