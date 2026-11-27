"""Búsqueda en miniatura: propuestas de expresiones y evaluación aislada.

Ejecutar en Ubuntu/WSL junto a l14; la expresión nunca se ejecuta como Python:
packing.py la interpreta tras validar un AST acotado dentro del sandbox.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.request import Request, ProxyHandler, HTTPRedirectHandler, build_opener
from program_db import ProgramDatabase

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'l14'))
from sandbox import run_sandboxed


def expression(text):
    if not isinstance(text,str): raise ValueError('salida no textual')
    match = re.search(r'```(?:python)?\s*\n(.*?)```', text, re.S | re.I)
    candidate = (match.group(1) if match else text).strip()
    if '\n' in candidate or len(candidate) > 500:
        raise ValueError('se requiere una sola expresión breve')
    return candidate


def sandbox_score(candidate, seed):
    source = Path(__file__).with_name('packing.py').read_text(encoding='utf-8')
    code = source + '\nprint("SCORE:",score(' + repr(candidate) + ',make_instances(' + str(int(seed)) + ')))\n'
    response = run_sandboxed(code, timeout=30, mem_limit=256*1024*1024)
    if response.get('status') != 'ok': raise RuntimeError('sandbox inconclusive: '+str(response.get('status')))
    result = response['result']['actions'][0]
    if result['status'] != 'ok': return None, result['output'][-500:]
    match = re.search(r'SCORE:\s*([0-9.]+)', result['output'])
    if not match: return None, 'sin puntuación'
    return float(match.group(1)), None


def run(generate, destination, steps=40, islands=4, temperature=.5, seed=31, evaluator=sandbox_score, model_info=None, selection='best',batch_steps=None):
    """Sin validación en selección; reanuda el registro y reconstruye las islas."""
    if steps < 1 or islands < 2 or temperature <= 0 or selection not in ('best','weighted') or (batch_steps is not None and batch_steps<1):
        raise ValueError('configuración inválida')
    output = Path(destination)
    seeds = ['-remaining', 'item-remaining']
    config={'type':'config', 'steps':steps, 'islands':islands, 'temperature':temperature,
            'seed':seed, 'train_seed':3101, 'validation_seed':3102,
            'seeds':seeds, 'selection':selection, 'model':model_info}
    old=[]; final_record=None
    if output.exists() and output.stat().st_size:
        records=[json.loads(line) for line in output.read_text(encoding='utf-8').splitlines()]
        recorded=records[0]
        if {k:recorded.get(k) for k in config}!=config: raise ValueError('configuración distinta')
        baseline=recorded['baseline_scores']
        old=records[1:]
        if old and old[-1].get('type')=='final':
            if len(old)!=steps+1: raise ValueError('registro final incompleto')
            final_record=old[-1]
            old=old[:-1]
        if len(old)>steps or any(r.get('type')!='step' or r.get('step')!=i for i,r in enumerate(old)):
            raise ValueError('secuencia de pasos inválida')
    else:
        baseline=[]
        for item in seeds:
            bins,error=evaluator(item,3101)
            if error or bins is None: raise RuntimeError('baseline evaluation failed: '+str(error))
            baseline.append(bins)
    db = ProgramDatabase(islands, seed)
    for island in range(islands):
        for item,bins in zip(seeds,baseline): db.insert(island,item,-bins)
    written=0
    with output.open('a', encoding='utf-8') as handle:
        def write(row):
            handle.write(json.dumps(row, ensure_ascii=False) + '\n'); handle.flush()
        if handle.tell()==0: write({**config,'baseline_scores':baseline})
        for step in range(steps):
            island = step % islands
            parents = (sorted(db.islands[island], key=lambda p:p.score, reverse=True)[:2]
                       if selection == 'best' else db.select_two(island, temperature))
            prompt = ('Propose one arithmetic expression to maximize for selecting a feasible bin in online bin packing. '
                'Only variables item and remaining, numbers, + - * / and parentheses are allowed. '
                'Return one expression only. Prior candidates, mean bins (lower is better):\n' +
                '\n'.join(f'{p.source} : {-p.score:.3f}' for p in parents))
            if step < len(old):
                previous=old[step]
                if previous['island']!=island or previous['parents']!=[p.source for p in parents] or previous['prompt']!=prompt:
                    raise ValueError('no se puede reconstruir el estado del archivo')
                proposed,bins,error=previous['proposal'],previous['train_bins'],previous['error']
            else:
                raw, usage = generate(prompt, seed + step)
                if type(usage.get('total_tokens')) is not int or usage['total_tokens']<0:
                    raise RuntimeError('model token usage missing or invalid')
                try:
                    proposed = expression(raw)
                except (SyntaxError, ValueError) as exc:
                    proposed, bins, error = None, None, str(exc)
                else:
                    bins, error = evaluator(proposed, 3101)
            if error is None and bins is not None: db.insert(island, proposed, -bins)
            reset = db.reset_worst() if (step + 1) % (islands * 5) == 0 else []
            if step<len(old):
                if reset!=previous['reset']: raise ValueError('reinicio no reproducible')
            else:
                write({'type':'step','step':step,'island':island,'parents':[p.source for p in parents],
                       'prompt':prompt,'raw':raw,'proposal':proposed,'train_bins':bins,
                       'error':error,'usage':usage,'reset':reset})
                written+=1
                if batch_steps is not None and written>=batch_steps and step+1<steps:return
        best = max((p for population in db.islands for p in population), key=lambda p:p.score)
        if final_record is not None:
            if final_record.get('best')!=best.source or final_record.get('train_bins')!=-best.score:
                raise ValueError('resultado final incompatible con el archivo')
            return
        heldout, error = evaluator(best.source, 3102)
        base, base_error = evaluator('-remaining', 3102)
        write({'type':'final', 'best':best.source, 'train_bins':-best.score,
               'validation_bins':heldout, 'validation_error':error,
               'best_fit_validation_bins':base, 'best_fit_error':base_error})


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--model')
    parser.add_argument('--output')
    parser.add_argument('--steps', type=int, default=40)
    parser.add_argument('--islands', type=int, default=4)
    parser.add_argument('--selection', choices=('best','weighted'), default='best')
    parser.add_argument('--temperature', type=float, default=.5)
    parser.add_argument('--batch-steps', type=int, help='cede la ranura tras guardar este número de propuestas nuevas')
    parser.add_argument('--wsl', action='store_true', help='Modelo en Windows y evaluación en Ubuntu WSL')
    parser.add_argument('--server-port', type=int, help='Reutiliza un servidor llama.cpp en localhost')
    parser.add_argument('--server-context', type=int, default=8192)
    parser.add_argument('--server-version', default='no especificada')
    parser.add_argument('--server-device', choices=('cpu','cuda'), help='Dispositivo declarado del servidor compartido')
    parser.add_argument('--evaluate', action='store_true', help='Lee expresión y semilla en JSON por stdin')
    args=parser.parse_args()
    if args.evaluate:
        request=json.load(sys.stdin)
        print(json.dumps(sandbox_score(request['expression'], int(request['seed']))))
        return
    if not args.model or not args.output: parser.error('--model y --output son obligatorios')
    if args.server_port and not args.server_device:parser.error('--server-device es obligatorio con --server-port')
    model_path=Path(args.model)
    split=re.match(r'^(.*)-(\d{5})-of-(\d{5})\.gguf$',model_path.name)
    if split:
        stem,index,total=split.groups()
        if int(index)!=1: raise ValueError('se necesita el primer fragmento')
        files=[model_path.with_name(f'{stem}-{i:05d}-of-{int(total):05d}.gguf') for i in range(1,int(total)+1)]
    else: files=[model_path]
    hashes={}
    for file in files:
        sha=hashlib.sha256()
        with file.open('rb') as stream:
            for block in iter(lambda:stream.read(1024*1024),b''): sha.update(block)
        hashes[file.name]=sha.hexdigest()
    if args.server_port:
        class NoRedirect(HTTPRedirectHandler):
            def redirect_request(self,*a,**k): raise RuntimeError('redirección no permitida')
        def generate(prompt, seed):
            payload={'model':model_path.name,'messages':[{'role':'user','content':prompt}],
                     'temperature':.7,'seed':seed,'max_tokens':100}
            request=Request(f'http://127.0.0.1:{args.server_port}/v1/chat/completions',
                data=json.dumps(payload).encode('utf8'),headers={'Content-Type':'application/json'})
            with build_opener(ProxyHandler({}),NoRedirect()).open(request,timeout=900) as response:
                result=json.load(response)
            if result.get('model')!=model_path.name: raise ValueError('modelo distinto en servidor')
            return result['choices'][0]['message']['content'], result.get('usage',{})
        runtime='llama.cpp server '+args.server_version
        context=args.server_context
    else:
        import llama_cpp
        from llama_cpp import Llama
        model=Llama(model_path=args.model, n_ctx=2048, n_gpu_layers=0, verbose=False)
        def generate(prompt, seed):
            response=model.create_chat_completion(messages=[{'role':'user','content':prompt}],
                temperature=.7, seed=seed, max_tokens=100)
            return response['choices'][0]['message']['content'], response.get('usage', {})
        runtime='llama_cpp '+llama_cpp.__version__
        context=2048
    evaluator=sandbox_score
    if args.wsl:
        linux_path=subprocess.check_output(['wsl','-d','Ubuntu','--','wslpath','-a',str(Path(__file__).resolve())],text=True).strip()
        def evaluator(candidate, seed):
            proc=subprocess.run(['wsl','-d','Ubuntu','--','python3',linux_path,'--evaluate'],
                                input=json.dumps({'expression':candidate,'seed':seed}),
                                capture_output=True,text=True,timeout=90)
            if proc.returncode: raise RuntimeError('WSL bridge failed: '+proc.stderr[-500:])
            return json.loads(proc.stdout)
    info={'sha256':hashes, 'runtime':runtime, 'context':context,
          'device_declared':args.server_device if args.server_port else 'cpu',
          'gpu_layers':None if args.server_port else 0, 'temperature':.7, 'max_tokens':100}
    run(generate,args.output,steps=args.steps,islands=args.islands,evaluator=evaluator,model_info=info,
        selection=args.selection,temperature=args.temperature,batch_steps=args.batch_steps)


if __name__ == '__main__': main()
