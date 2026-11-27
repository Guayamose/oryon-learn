"""Referencia llama.cpp sin gramática de herramientas; mismos IDs de prompt."""
import argparse,asyncio,hashlib,importlib.util,json
from pathlib import Path
import aiohttp,gguf
from aiohttp import web
from transformers import AutoTokenizer
parser=argparse.ArgumentParser();parser.add_argument('--gguf',required=True,type=Path);parser.add_argument('--tokenizer',required=True)
args=parser.parse_args();root=Path(__file__).resolve().parent;model=args.gguf
tok=AutoTokenizer.from_pretrained(args.tokenizer,local_files_only=True)
reader=gguf.GGUFReader(str(model));tok.chat_template=reader.get_field('tokenizer.chat_template').contents();del reader
spec=importlib.util.spec_from_file_location('ownserver',root/'server.py')
own=importlib.util.module_from_spec(spec);spec.loader.exec_module(own)
NAME=own.MODEL;DIGEST=own.DIGEST;UPSTREAM='http://127.0.0.1:11442/completion'
async def validate_upstream(app):
    digest=hashlib.sha256()
    with model.open('rb') as file:
        for part in iter(lambda:file.read(1024*1024),b''):digest.update(part)
    if digest.hexdigest()!=DIGEST:raise RuntimeError('hash del GGUF inesperado')
    async with aiohttp.ClientSession() as session:
        async with session.get(UPSTREAM.rsplit('/',1)[0]+'/props') as response:
            response.raise_for_status();props=await response.json()
    if Path(props['model_path']).resolve()!=model.resolve():raise RuntimeError('la referencia sirve otro modelo')
async def tags(request):return web.json_response({'models':[{'name':NAME,'digest':DIGEST}]})
async def chat(request):
    data=await request.json();opts=data.get('options',{});stream=data.get('stream',True)
    if data.get('model')!=NAME or set(opts)-{'num_ctx','num_predict','temperature','seed'} or opts.get('num_ctx',4096)!=4096:
        return web.json_response({'error':'modelo u opciones no implementadas'},status=400)
    if stream and data.get('tools'):return web.json_response({'error':'herramientas en streaming no implementadas'},status=400)
    try:
        ids=tok.apply_chat_template(data['messages'],tools=data.get('tools') or None,tokenize=True,add_generation_prompt=True)
        if hasattr(ids,'keys'):ids=ids['input_ids']
        maximum=opts.get('num_predict',96)
        if len(ids)+maximum>4096:raise ValueError('contexto excedido')
    except Exception as e:return web.json_response({'error':str(e)},status=400)
    payload={'prompt':ids,'n_predict':maximum,'temperature':opts.get('temperature',.3),'seed':opts.get('seed',0),
             'top_k':0,'top_p':1,'min_p':0,'repeat_penalty':1,'cache_prompt':False,'stream':stream}
    if data.get('format'):
        return web.json_response({'error':'esquema no implementado en referencia cruda'},status=400)
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=600)) as session:
            async with session.post(UPSTREAM,json=payload) as upstream:
                if upstream.status>=400:return web.json_response({'error':await upstream.text()},status=upstream.status)
                if not stream:
                    result=await upstream.json();message=own.parse_calls(result['content'])
                    return web.json_response({'model':NAME,'message':message,'done':True,
                        'done_reason':'stop' if result['stop_type'] in ('eos','word') else 'length',
                        'prompt_eval_count':result['tokens_evaluated'],'eval_count':result['tokens_predicted']})
                response=web.StreamResponse(headers={'Content-Type':'application/x-ndjson'});await response.prepare(request)
                try:
                    async for raw in upstream.content:
                        line=raw.decode('utf-8').strip()
                        if not line.startswith('data: '):continue
                        event=json.loads(line[6:]);finished=event.get('stop',False)
                        out={'model':NAME,'message':{'role':'assistant','content':event.get('content','')},'done':finished}
                        if finished:out.update(done_reason='stop' if event['stop_type'] in ('eos','word') else 'length',prompt_eval_count=event['tokens_evaluated'],eval_count=event['tokens_predicted'])
                        await response.write((json.dumps(out,ensure_ascii=False)+'\n').encode())
                except (ConnectionResetError,asyncio.CancelledError):pass
                return response
    except Exception as e:return web.json_response({'error':str(e)},status=502)
app=web.Application();app.on_startup.append(validate_upstream);app.router.add_get('/api/tags',tags);app.router.add_post('/api/chat',chat)
if __name__=='__main__':web.run_app(app,host='127.0.0.1',port=11434,handler_cancellation=True)
