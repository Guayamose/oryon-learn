"""Resume revisión explícita de cadenas seleccionadas; no genera etiquetas."""
import argparse
from collections import Counter,defaultdict
import hashlib
import json
from pathlib import Path

def digest(path):return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--selection',required=True);ap.add_argument('--review',required=True)
    ap.add_argument('--output',required=True);args=ap.parse_args()
    selected=json.loads(Path(args.selection).read_text(encoding='utf8'))
    review=json.loads(Path(args.review).read_text(encoding='utf8'))
    if review.get('reviewer')!='asistente' or review.get('selection_sha256')!=digest(args.selection):
        raise ValueError('Se exige la procedencia explícita de la revisión y la selección exacta')
    rows=selected['rows'];annotations=review.get('annotations',[])
    key=lambda row:(row['round'],row['position'],row['problem'])
    selected_keys=[key(row) for row in rows];review_keys=[key(row) for row in annotations]
    if (len(rows)!=selected['selected'] or len(set(selected_keys))!=len(rows) or
        len(annotations)!=len(rows) or len(set(review_keys))!=len(annotations) or set(review_keys)!=set(selected_keys)):
        raise ValueError('Faltan, sobran o se duplican revisiones')
    by_key={key(row):row for row in rows};counts=Counter();by_origin=defaultdict(Counter)
    for annotation in annotations:
        status=annotation.get('status');note=annotation.get('note')
        if status not in ('valid','invalid','uncertain') or not isinstance(note,str) or not note.strip():
            raise ValueError('Cada cadena requiere juicio y nota explicativa')
        origin=by_key[key(annotation)]['origin'];counts[status]+=1;by_origin[origin][status]+=1
    n=len(rows);known=counts['valid']+counts['invalid']
    output={'scope':'Juicio de un asistente sobre ocurrencias seleccionadas de train; no es anotación humana ni auditoría de toda la población.',
            'selected':n,'status_counts':{name:counts[name] for name in ('valid','invalid','uncertain')},
            'invalid_fraction_of_all':counts['invalid']/n if n else None,
            'invalid_fraction_among_decided':counts['invalid']/known if known else None,
            'range_if_uncertain_reclassified':[counts['invalid']/n,(counts['invalid']+counts['uncertain'])/n] if n else None,
            'by_origin':{origin:{name:counter[name] for name in ('valid','invalid','uncertain')} for origin,counter in by_origin.items()},
            'note':'Una racionalización se genera con la respuesta conocida; los juicios inciertos no se convierten automáticamente en aciertos o errores.',
            'selection_sha256':digest(args.selection),'review_sha256':digest(args.review),'code_sha256':digest(__file__)}
    target=Path(args.output);target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(json.dumps(output,ensure_ascii=False,indent=2),encoding='utf8')
    print('Revisión del asistente:',n,'cadenas;',counts['invalid'],'incorrectas y',counts['uncertain'],'inciertas')

if __name__=='__main__':main()
