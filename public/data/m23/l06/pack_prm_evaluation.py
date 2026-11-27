"""Empaqueta puntuaciones PRM y adaptador entrenado; restaura y reaudita antes de publicar."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import zipfile

def digest_bytes(value):return hashlib.sha256(value).hexdigest()
def digest(path):return digest_bytes(Path(path).read_bytes())

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--adapter',required=True)
    ap.add_argument('--audit',required=True);ap.add_argument('--scores',required=True);ap.add_argument('--output',required=True);ap.add_argument('--restore',required=True)
    args=ap.parse_args();run=Path(args.run);adapter=Path(args.adapter);output=Path(args.output);restore=Path(args.restore)
    if output.exists() or restore.exists():raise FileExistsError('Usa destinos nuevos, sin alterar archivos previos')
    audit=json.loads(Path(args.audit).read_text(encoding='utf8'))
    if audit.get('problems')!=200 or audit.get('candidates')!=1600 or audit.get('source_sha256')!=digest(args.scores) or audit.get('protocol_sha256')!=digest(run/'protocol.json') or audit.get('summary_sha256')!=digest(run/'summary.json') or audit.get('adapter_sha256')!=digest(adapter/'adapter_model.safetensors') or audit.get('auditor_sha256')!=digest(Path(__file__).with_name('audit_prm_selection.py')):raise ValueError('Auditoría o fuentes incompatibles')
    files={}
    for name in ('protocol.json','summary.json'):
        files['run/'+name]=(run/name).read_bytes()
    for i in range(200):
        name=f'p{i:04d}.json';blob=(run/name).read_bytes()
        if audit['group_sha256'].get(name)!=digest_bytes(blob):raise ValueError('Grupo alterado tras auditoría')
        files['run/'+name]=blob
    files['run/audit.json']=Path(args.audit).read_bytes()
    for name in ('adapter_model.safetensors','training.json','tokenizer.json','tokenizer_config.json','chat_template.jinja'):
        files['adapter/'+name]=(adapter/name).read_bytes()
    original=(adapter/'adapter_config.json').read_bytes();config=json.loads(original)
    config['base_model_name_or_path']='Qwen/Qwen2.5-0.5B-Instruct'
    files['adapter/adapter_config.json']=json.dumps(config,ensure_ascii=False,indent=2).encode('utf8')
    banned=('/mnt/c/Users/','C:\\Users\\','/home/Guayamose/','site-packages')
    for name,value in files.items():
        if name.endswith(('.json','.jinja')) and any(x.lower() in value.decode('utf8').lower() for x in banned):raise ValueError('Ruta local en '+name)
    manifest={'scope':'Puntuaciones de 200 problemas y adaptador LoRA entrenado; no incluye pesos base ni logs.',
              'base_model':'Qwen/Qwen2.5-0.5B-Instruct','base_revision':'7ae557604adf67be50417f59c2c2f167def9a775',
              'original_adapter_config_sha256':digest_bytes(original),'portable_adapter_config_sha256':digest_bytes(files['adapter/adapter_config.json']),
              'config_change':'Solo se sustituye base_model_name_or_path local por el identificador del modelo.',
              'members_sha256':{name:digest_bytes(value) for name,value in files.items()}}
    files['manifest.json']=json.dumps(manifest,ensure_ascii=False,indent=2).encode('utf8')
    output.parent.mkdir(parents=True,exist_ok=True);partial=output.with_suffix(output.suffix+'.partial')
    if partial.exists():raise FileExistsError('Ya existe un temporal: conservar y revisar')
    with zipfile.ZipFile(partial,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
        for name,value in files.items():archive.writestr(name,value)
    restore.mkdir(parents=True)
    with zipfile.ZipFile(partial) as archive:
        if archive.testzip() or set(archive.namelist())!=set(files):raise ValueError('ZIP incompleto o corrupto')
        archive.extractall(restore)
    for name,value in files.items():
        if digest(restore/name)!=digest_bytes(value):raise ValueError('Restauración distinta')
    result=restore/'restored-audit.json'
    subprocess.run([sys.executable,str(Path(__file__).with_name('audit_prm_selection.py')),'--run',str(restore/'run'),
                    '--scores',args.scores,'--adapter',str(restore/'adapter'),'--output',str(result)],check=True)
    output.parent.mkdir(parents=True,exist_ok=True);partial.replace(output)
    print('Archivo portable restaurado y reauditado:',output,'SHA256',digest(output),'bytes',output.stat().st_size)

if __name__=='__main__':main()
