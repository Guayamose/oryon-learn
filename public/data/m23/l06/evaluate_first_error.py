"""Evalúa localización del primer error con etiquetas suministradas."""
import argparse
import hashlib
import json
from pathlib import Path
import random
import torch
from transformers import AutoTokenizer,AutoModelForSequenceClassification
from peft import PeftModel

REV='7ae557604adf67be50417f59c2c2f167def9a775'

def summarize_rows(rows):
    def metrics(eligible):
        hits=sum(x['reference_first_error']==x['predicted'] for x in eligible)
        values=[int(x['reference_first_error']==x['predicted']) for x in eligible]
        rng=random.Random(73)
        boots=sorted(sum(rng.choice(values) for _ in values)/len(values) for _ in range(2000)) if values else []
        return {'n':len(values),'hits':hits,'accuracy':hits/len(values) if values else None,
                'bootstrap_95':[boots[49],boots[1949]] if boots else None}
    eligible=[x for x in rows if x['scorable'] and x['reference_first_error'] is not None]
    primary=metrics(eligible)
    return {'n':len(rows),'n_unscorable':sum(not x['scorable'] for x in rows),
            'n_ambiguous':sum(x['ambiguous'] for x in rows),
            'n_with_error':primary['n'],'exact_first_error_hits':primary['hits'],
            'accuracy_on_error_cases':primary['accuracy'],'bootstrap_95_on_error_cases':primary['bootstrap_95'],
            'sensitivity_excluding_ambiguous':metrics([x for x in eligible if not x['ambiguous']])}

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--data',required=True); ap.add_argument('--adapter',required=True)
    ap.add_argument('--model-path',required=True); ap.add_argument('--output',required=True)
    args=ap.parse_args()
    if Path(args.model_path).name!=REV: ap.error('Revisión de base incorrecta')
    train=json.loads((Path(args.adapter)/'training.json').read_text(encoding='utf8'))
    if train.get('scope')!='full':raise ValueError('Se requiere un adaptador de campaña completa')
    h=hashlib.sha256()
    with (Path(args.model_path)/'model.safetensors').open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    if h.hexdigest()!=train.get('model_sha256'):raise ValueError('El modelo base no coincide con el usado para entrenar')
    actual=hashlib.sha256((Path(args.adapter)/'adapter_model.safetensors').read_bytes()).hexdigest()
    if actual!=train['adapter_sha256']: raise ValueError('Adaptador alterado')
    data=json.loads(Path(args.data).read_text(encoding='utf8'))
    if len(data)!=50 or len({x['question'] for x in data})!=50: raise ValueError('Se esperan 50 problemas distintos')
    for row in data:
        if not isinstance(row.get('scorable',True),bool) or not isinstance(row.get('ambiguous',False),bool):
            raise ValueError('Marcas de puntuación o ambigüedad inválidas')
        if row['first_error'] is not None and (type(row['first_error']) is not int or not 0<=row['first_error']<len(row['steps'])):
            raise ValueError('Índice de primer error inválido')
    tok=AutoTokenizer.from_pretrained(args.adapter,local_files_only=True); tok.pad_token=tok.eos_token
    tok.truncation_side='left'
    base=AutoModelForSequenceClassification.from_pretrained(args.model_path,num_labels=1,dtype=torch.bfloat16,local_files_only=True)
    base.config.pad_token_id=tok.pad_token_id
    model=PeftModel.from_pretrained(base,args.adapter).to('cuda').eval()
    result=[]
    for row in data:
        steps=row['steps']
        texts=['Question: '+row['question']+'\nSolution: '+'\n'.join(steps[:i+1]) for i in range(len(steps))]
        scores=[]; truncated=0
        with torch.inference_mode():
            for start in range(0,len(texts),8):
                original=tok(texts[start:start+8],padding=False,truncation=False)
                truncated+=sum(len(ids)>768 for ids in original['input_ids'])
                enc=tok(texts[start:start+8],padding=True,truncation=True,max_length=768,return_tensors='pt').to('cuda')
                logits=model(**enc).logits.squeeze(-1).float()
                if not torch.isfinite(logits).all(): raise ValueError('Puntuación no finita')
                scores.extend(torch.sigmoid(logits).cpu().tolist())
        predicted=min(range(len(scores)),key=lambda i:scores[i])
        result.append({'reference_first_error':row['first_error'],'predicted':predicted,
                       'scorable':row.get('scorable',True),'ambiguous':row.get('ambiguous',False),
                       'scores':scores,'prefixes_truncated':truncated})
    summary={**summarize_rows(result),'prefixes_truncated':sum(x['prefixes_truncated'] for x in result),
             'dataset_sha256':hashlib.sha256(Path(args.data).read_bytes()).hexdigest(),
             'adapter_sha256':actual,'rows':result}
    Path(args.output).write_text(json.dumps(summary,indent=2),encoding='utf8')
    print('Primer error identificado:',summary['exact_first_error_hits'],'de',summary['n_with_error'],'casos puntuables con error entre',len(result),'soluciones',
          'prefijos truncados:',summary['prefixes_truncated'],flush=True)

if __name__=='__main__': main()
