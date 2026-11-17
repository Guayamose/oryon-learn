"""Puntuación del ORM con lotes verificables y reanudables, sin reentrenar."""
import argparse,hashlib,json,math
from pathlib import Path
import train_generate_fast as common
import answer_extract_v2 as extractor

MODEL='Qwen/Qwen2.5-0.5B-Instruct'
REV='7ae557604adf67be50417f59c2c2f167def9a775'

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--train',required=True);ap.add_argument('--test',required=True)
    ap.add_argument('--adapter',required=True);ap.add_argument('--model-path',required=True)
    ap.add_argument('--output',required=True);ap.add_argument('--device',choices=['cpu','cuda'],default='cuda')
    ap.add_argument('--batch',type=int,default=8);ap.add_argument('--smoke',action='store_true')
    args=ap.parse_args()
    if Path(args.model_path).name!=REV or args.batch<1:ap.error('Modelo o lote no válido')
    import torch,transformers,peft
    from transformers import AutoTokenizer,AutoModelForSequenceClassification
    from peft import PeftModel
    if args.device=='cuda' and not torch.cuda.is_available():raise RuntimeError('Se requiere CUDA')
    if args.device=='cpu':torch.set_num_threads(2)
    train=[json.loads(x) for x in Path(args.train).read_text(encoding='utf8').splitlines()]
    test=[json.loads(x) for x in Path(args.test).read_text(encoding='utf8').splitlines()]
    valid=[r for r in train if 1800<=r['problem']<2000 and r['label'] is not None]
    if not args.smoke:
        if (len(train)!=32000 or {(r['problem'],r['sample']) for r in train}!={(i,j) for i in range(2000) for j in range(16)}
            or len(test)!=12800 or {(r['problema'],r['muestra']) for r in test}!={(i,j) for i in range(200) for j in range(64)}):
            raise ValueError('Registros de entrenamiento o prueba incompletos')
        for row in train:
            answer=extractor.extract(row['text'],truncated=row['truncated'])
            if (row.get('extractor_version')!='v2-final-line-nontruncated' or row['answer']!=answer
                or row['label']!=(None if answer is None else int(answer==row['reference']))):
                raise ValueError('Las etiquetas no corresponden al extractor v2')
        derived_path=Path(args.train).with_suffix(Path(args.train).suffix+'.protocol.json')
        derived=json.loads(derived_path.read_text(encoding='utf8'))
        if (derived['smoke'] is not False or derived['rows']!=32000
            or derived['output_sha256']!=common.digest(args.train)
            or derived['extractor_sha256']!=common.digest(extractor.__file__)
            or derived['helper_sha256']!=common.digest(common.__file__)
            or derived['code_sha256']!=common.digest(Path(__file__).with_name('relabel_answers_v2.py'))):
            raise ValueError('La derivación no coincide con el corpus y el extractor v2')
    if not valid or not test:raise ValueError('Sin validación o sin prueba')
    source=Path(args.model_path);adapter=Path(args.adapter)
    if not args.smoke:
        training=json.loads((adapter.parent/'protocol.json').read_text(encoding='utf8'))
        completed=json.loads((adapter/'completed.json').read_text(encoding='utf8'))
        if (training['model']!=MODEL or training['revision']!=REV or training['smoke'] is not False
            or training['input_sha256']!=common.digest(args.train)
            or completed['step']!=training['steps']
            or completed['adapter_sha256']!=common.digest(adapter/'adapter_model.safetensors')
            or not {'adapter_config.json','adapter_model.safetensors','tokenizer_config.json','tokenizer.json','chat_template.jinja'}<=completed['files_sha256'].keys()
            or any(common.digest(adapter/name)!=sha for name,sha in completed['files_sha256'].items())):
            raise ValueError('El adaptador no procede del entrenamiento completo con este corpus')
    base_names=['config.json','generation_config.json','tokenizer_config.json','tokenizer.json','merges.txt','vocab.json','model.safetensors']
    base_hash={n:common.digest(source/n) for n in base_names}
    if not args.smoke and (training['model_sha256']!=base_hash
                           or training['code_sha256']!=common.digest(Path(__file__).with_name('train_orm_checkpoint.py'))
                           or training['helper_sha256']!=common.digest(common.__file__)):
        raise ValueError('El modelo base o el código de entrenamiento no coinciden')
    adapter_names=['adapter_config.json','adapter_model.safetensors','tokenizer_config.json','tokenizer.json','chat_template.jinja']
    adapter_hash={n:common.digest(adapter/n) for n in adapter_names}
    device_info={'name':torch.cuda.get_device_name(),'capability':list(torch.cuda.get_device_capability()),'cuda':torch.version.cuda} if args.device=='cuda' else {'name':'cpu'}
    protocol={'model':MODEL,'revision':REV,'base_sha256':base_hash,'adapter_sha256':adapter_hash,
              'train_sha256':common.digest(args.train),'test_sha256':common.digest(args.test),
              'code_sha256':common.digest(__file__),'helper_sha256':common.digest(common.__file__),
              'extractor_sha256':common.digest(extractor.__file__),
              'derivation_sha256':common.digest(derived_path) if not args.smoke else None,
              'torch':torch.__version__,'transformers':transformers.__version__,'peft':peft.__version__,
              'device':device_info,'dtype':'bfloat16','batch':args.batch,'max_length':768,'smoke':args.smoke}
    out=Path(args.output);meta=out/'protocol.json'
    if out.exists() and any(out.iterdir()) and not meta.exists():raise ValueError('Salida previa sin manifiesto')
    out.mkdir(parents=True,exist_ok=True)
    if meta.exists():
        if json.loads(meta.read_text(encoding='utf8'))!=protocol:raise ValueError('Protocolo distinto')
    else:common.atomic_write(meta,json.dumps(protocol,ensure_ascii=False,indent=2).encode('utf8'))
    tok=AutoTokenizer.from_pretrained(adapter,local_files_only=True);tok.pad_token=tok.eos_token
    base=AutoModelForSequenceClassification.from_pretrained(source,num_labels=1,dtype=torch.bfloat16,local_files_only=True)
    base.config.pad_token_id=tok.pad_token_id
    model=PeftModel.from_pretrained(base,adapter).to(args.device).eval()
    def process(name,rows,question_key,text_key):
        parts=out/(name+'-parts');parts.mkdir(exist_ok=True);results=[]
        for start in range(0,len(rows),args.batch):
            group=rows[start:start+args.batch];file=parts/f'batch-{start:08}.json'
            identities=[(r['problem'],r['sample']) if name=='valid' else (r['problema'],r['muestra']) for r in group]
            if file.exists():
                payload=json.loads(file.read_text(encoding='utf8'));values=payload['values']
                data=json.dumps(values,separators=(',',':')).encode('utf8')
                if payload['sha256']!=hashlib.sha256(data).hexdigest():raise ValueError('Checkpoint de puntuación corrupto')
                if [tuple(v['id']) for v in values]!=identities:raise ValueError('Identidades de puntuación no coinciden')
                if any(not math.isfinite(v['score']) or not 0<=v['score']<=1 or not 1<=v['tokens']<=768 for v in values):
                    raise ValueError('Puntuación inválida')
            else:
                texts=['Question: '+r[question_key]+'\nSolution: '+r[text_key] for r in group]
                inputs=tok(texts,padding=True,truncation=True,max_length=768,return_tensors='pt').to(args.device)
                with torch.inference_mode():
                    logits=model(**inputs).logits.squeeze(-1).float()
                    if not torch.isfinite(logits).all():raise ValueError('Puntuación no finita')
                    scores=torch.sigmoid(logits).cpu().tolist()
                tokens=inputs['attention_mask'].sum(dim=1).cpu().tolist()
                values=[{'id':list(key),'score':score,'tokens':length} for key,score,length in zip(identities,scores,tokens)]
                data=json.dumps(values,separators=(',',':')).encode('utf8')
                common.atomic_write(file,json.dumps({'values':values,'sha256':hashlib.sha256(data).hexdigest()}).encode('utf8'))
            results.extend(values)
            if start%800==0:
                memory={'allocated_bytes':torch.cuda.max_memory_allocated(),'reserved_bytes':torch.cuda.max_memory_reserved()} if args.device=='cuda' else None
                print(name,start+len(group),'de',len(rows),'pico',memory,flush=True)
        return results
    val_scores=process('valid',valid,'question','text')
    test_scores=process('test',test,'pregunta','texto')
    positives=[v['score'] for v,r in zip(val_scores,valid) if r['label']==1]
    negatives=[v['score'] for v,r in zip(val_scores,valid) if r['label']==0]
    if not positives or not negatives:raise ValueError('Validación necesita ambas clases')
    def rates(t):return (sum(s>=t for s in positives)/len(positives),sum(s>=t for s in negatives)/len(negatives))
    threshold=max([i/100 for i in range(101)],key=lambda t:rates(t)[0]-rates(t)[1])
    print('Umbral validación',threshold,'TPR/FPR',rates(threshold),flush=True)
    scored=[]
    for row,value in zip(test,test_scores):
        answer=extractor.extract(row['texto'],truncated=row.get('truncada',False))
        scored.append({**row,'respuesta_original':row['respuesta'],'respuesta':answer,
                       'score':value['score'],'tokens_verificador':value['tokens']})
    output=out/'orm_test_scores.jsonl'
    payload=''.join(json.dumps(r,ensure_ascii=False)+'\n' for r in scored).encode('utf8')
    if output.exists():
        if common.digest(output)!=hashlib.sha256(payload).hexdigest():raise ValueError('Ensamblado divergente')
    else:common.atomic_write(output,payload)
    threshold_data={'threshold':threshold,'tpr_fpr':list(rates(threshold))}
    threshold_file=out/'threshold.json'
    if threshold_file.exists():
        if json.loads(threshold_file.read_text(encoding='utf8'))!=threshold_data:raise ValueError('Umbral guardado divergente')
    else:common.atomic_write(threshold_file,json.dumps(threshold_data).encode('utf8'))
    print('Prueba ensamblada',len(scored),'filas; SHA256',common.digest(output),flush=True)

if __name__=='__main__':main()
