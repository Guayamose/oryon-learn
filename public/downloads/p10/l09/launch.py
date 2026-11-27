"""Servidor local didáctico. El GGUF y el tokenizador se indican en argumentos."""
import argparse, hashlib, importlib.util
from pathlib import Path
import gguf, torch, uvicorn
from transformers import AutoTokenizer

parser=argparse.ArgumentParser()
parser.add_argument('--gguf',required=True,type=Path)
parser.add_argument('--tokenizer',required=True)
parser.add_argument('--device',choices=['cpu','cuda'],default='cuda')
parser.add_argument('--port',type=int,default=11434)
parser.add_argument('--probe',help='Archivo opcional para guardar probabilidades de dos prompts')
args=parser.parse_args();folder=Path(__file__).resolve().parent;path=args.gguf
def get(name,file):
    spec=importlib.util.spec_from_file_location(name,folder/file)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module
def sha256(path):
    digest=hashlib.sha256()
    with path.open('rb') as f:
        for part in iter(lambda:f.read(1024*1024),b''):digest.update(part)
    return digest.hexdigest()
assert sha256(path)=='626b4a6678b86442240e33df819e00132d3ba7dddfe1cdc4fbb18e0a9615c62d'
tokenizer=AutoTokenizer.from_pretrained(args.tokenizer,local_files_only=True)
reader=gguf.GGUFReader(str(path));tokenizer.chat_template=reader.get_field('tokenizer.chat_template').contents();del reader
dfa=get('token_dfa','token_dfa.py').build_table(tokenizer)
qwen=get('own_qwen','qwen_forward.py');batch=get('batch','qwen_batch.py');server=get('server','server.py')
print('Cargando tensores Q4_K_M como float16 en',args.device,flush=True)
weights=qwen.load_gguf(path,device=args.device,dtype=torch.float16)
if args.probe:
    # La sonda es un recurso opcional que el lector puede implementar con forward().
    import importlib
    probe=importlib.import_module('probe')
    probe.probe(qwen,weights,tokenizer,args.probe)
engine=batch.Engine(weights,36,16,2,1e-6,1e6,valid_vocab=len(tokenizer))
app=server.create_app(engine,tokenizer,dfa,context=4096)
uvicorn.run(app,host='127.0.0.1',port=args.port,log_level='info')
