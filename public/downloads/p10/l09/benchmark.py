"""Mismo conjunto y configuración para dos servidores iniciados por separado."""
import argparse, concurrent.futures, json, statistics, subprocess, threading, time
from pathlib import Path
import psutil, requests

parser=argparse.ArgumentParser()
parser.add_argument('--backend',required=True,choices=['propio','llama-cpp'])
parser.add_argument('--pid',required=True,type=int)
parser.add_argument('--output',required=True)
args=parser.parse_args()
api='http://127.0.0.1:11434';model='qwen2.5:3b-instruct'
digest='626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d'
assert any(x['name']==model and x['digest']==digest for x in requests.get(api+'/api/tags',timeout=10).json()['models'])
prompts=['Explica brevemente qué es una célula.','Escribe una frase sobre el agua.',
         'Describe la diferencia entre una suma y un producto.','Da dos ejemplos de animales.']
process=psutil.Process(args.pid)
def sample():
    rss=process.memory_info().rss
    try:
        rows=subprocess.check_output(['nvidia-smi','--query-compute-apps=pid,used_gpu_memory','--format=csv,noheader,nounits'],text=True,stderr=subprocess.DEVNULL)
        gpu=sum(int(b.strip()) for row in rows.splitlines() for a,b in [row.split(',')] if int(a.strip())==args.pid)
    except Exception:gpu=None
    return {'rss_bytes':rss,'reported_process_gpu_mib':gpu}
def one(prompt):
    body={'model':model,'messages':[{'role':'user','content':prompt}], 'stream':True,
          'options':{'temperature':0,'seed':17,'num_predict':32,'num_ctx':4096}}
    start=time.perf_counter();first=None;events=[]
    error=None
    try:
        with requests.post(api+'/api/chat',json=body,stream=True,timeout=(10,600)) as response:
            response.raise_for_status()
            for line in response.iter_lines():
                if not line:continue
                event=json.loads(line);events.append(event)
                if first is None and event.get('message',{}).get('content'):first=time.perf_counter()-start
    except Exception as exc:error=repr(exc)
    elapsed=time.perf_counter()-start
    if not events or not events[-1].get('done'):error=error or 'sin evento final'
    return {'prompt':prompt,'ttft_s':first,'elapsed_s':elapsed,'events':len(events),
            'text':''.join(e.get('message',{}).get('content','') for e in events),
            'eval_count':events[-1].get('eval_count') if events else None,'error':error}
# Calentamiento independiente, no incluido en la medición.
warm=one(prompts[0]);samples=[]
for concurrency in (1,2):
    start=time.perf_counter();measurements=[];stop=threading.Event()
    def observe():
        while not stop.is_set():
            measurements.append(sample());stop.wait(.5)
    watcher=threading.Thread(target=observe);watcher.start()
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=concurrency) as pool:
            results=list(pool.map(one,prompts))
    finally:stop.set();watcher.join()
    samples.append({'concurrency':concurrency,'wall_s':time.perf_counter()-start,'memory_samples':measurements,'results':results})
result={'backend':args.backend,'model':model,'digest':digest,'context':4096,'temperature':0,
        'max_new_tokens':32,'warmup':warm,'samples':samples,
        'note':'Picos muestreados cada 0,5 s pueden omitir máximos breves; eventos no equivalen a tokens sin contadores.'}
Path(args.output).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print('Guardado',args.output)
