"""Juez interactivo local con dos herramientas de lectura sobre 50 trazas ficticias."""
import json
import os
from pathlib import Path
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer
from annotated50 import annotated

torch.set_num_threads(4)
MODEL='Qwen/Qwen2.5-0.5B-Instruct'
REV='7ae557604adf67be50417f59c2c2f167def9a775'
LABELS={'exito','final','formato','herramienta','observacion'}
local=Path(__file__).with_name('agent-runs.json')
source=local if local.exists() else next((p/'public/data/m23/l27/agent-runs.json' for p in Path(__file__).resolve().parents if (p/'public/data/m23/l27/agent-runs.json').exists()),None)
if source is None: raise FileNotFoundError('download agent-runs.json alongside this script')
rows=annotated(json.loads(source.read_text(encoding='utf-8')))
destination=Path(os.environ.get('ORYON_JUDGE_OUTPUT','judge50.jsonl'))
completed=set()
if destination.exists():
    for line in destination.read_text(encoding='utf-8').splitlines():
        row=json.loads(line)
        if row['model']!=MODEL or row['revision']!=REV: raise ValueError('different judge model')
        if row['index'] in completed: raise ValueError('duplicate record')
        completed.add(row['index'])

device=os.environ.get('ORYON_JUDGE_DEVICE','cpu')
tokenizer=AutoTokenizer.from_pretrained(MODEL,revision=REV,local_files_only=True)
model=AutoModelForCausalLM.from_pretrained(MODEL,revision=REV,local_files_only=True,
    dtype=torch.float32 if device=='cpu' else torch.bfloat16).to(device).eval()

def generate(messages,max_new):
    batch=tokenizer.apply_chat_template(messages,tokenize=True,add_generation_prompt=True,return_tensors='pt')
    if hasattr(batch,'keys'):
        batch={k:v.to(device) for k,v in batch.items()}
    else:
        batch={'input_ids':batch.to(device)}
    with torch.inference_mode():
        out=model.generate(**batch,do_sample=False,max_new_tokens=max_new,pad_token_id=tokenizer.eos_token_id)
    ids=out[0,batch['input_ids'].shape[1]:]
    return {'text':tokenizer.decode(ids,skip_special_tokens=True).strip(),
            'input_tokens':batch['input_ids'].shape[1],'output_tokens':len(ids)}

def summarize(row):
    a=row['agent']
    if row['variant']=='react':
        events=[{k:e.get(k) for k in ('action','observation','final','error')} for e in a['events']]
    else:
        events=[{k:a.get(k) for k in ('raw','observation','error')}]
    return json.dumps(events,ensure_ascii=False)

system=('Classify an agent trace. Choose exactly one label: exito if the checker says success; '
        'herramienta if a tool is unknown or errors; formato if parsing or response format fails; '
        'observacion if a tool succeeds but the task remains unfinished; final if it ends without a useful action. '
        'When several apply, use this priority: exito, herramienta, formato, observacion, final.')

with destination.open('a',encoding='utf-8') as output:
    for index,row in enumerate(rows):
        if index in completed: continue
        messages=[{'role':'system','content':system},{'role':'user','content':
            'First choose one read-only inspection tool: reply exactly {"tool":"events"} or {"tool":"state"}.'}]
        tool_choice=generate(messages,32)
        try:
            choice=json.loads(tool_choice['text'])
            tool=choice['tool'] if isinstance(choice,dict) and set(choice)=={'tool'} else None
        except (ValueError,TypeError,KeyError): tool=None
        if tool not in ('events','state'):
            decision={'text':'','input_tokens':0,'output_tokens':0}; prediction='invalid_tool'
        else:
            observation=summarize(row) if tool=='events' else json.dumps({'success':row['success_checker']})
            # No action performed: both tools read an existing local record.
            messages += [{'role':'assistant','content':tool_choice['text']},
                         {'role':'user','content':'Tool '+tool+' returned: '+observation+
                          '\nChecker success: '+str(row['success_checker'])+
                          '. Reply with exactly one label, no explanation.'}]
            decision=generate(messages,12)
            prediction=decision['text'].strip().lower()
            if prediction not in LABELS: prediction='invalid_label'
        event={'index':index,'task':row['task'],'variant':row['variant'],'attempt':row['attempt'],
               'model':MODEL,'revision':REV,'device':device,'reference':row['label'],
               'reference_annotator':'assistant','tool_choice':tool_choice,'decision':decision,'prediction':prediction}
        output.write(json.dumps(event,ensure_ascii=False)+'\n'); output.flush()
        print(index,prediction,row['label'],flush=True)
