"""Empaqueta la campaña PRM completa y prueba su restauración antes de publicar."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''):h.update(b)
    return h.hexdigest()

def portable(value):
    if isinstance(value,dict):return all(portable(k) and portable(v) for k,v in value.items())
    if isinstance(value,list):return all(portable(x) for x in value)
    if isinstance(value,str):
        text=value.replace('\\','/').lower()
        local_root=re.search(r'(?:[a-z]:/users/|/mnt/[a-z]/users/|/home/[^/\s]+/|/site-packages/)',text)
        return not local_root and not any(s in text for s in ('/.cache/huggingface/','/.venv/'))
    return True

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--audit',required=True)
    ap.add_argument('--samples',required=True);ap.add_argument('--output',required=True);ap.add_argument('--manifest',required=True)
    args=ap.parse_args();run=Path(args.run);source=Path(args.samples);audit_path=Path(args.audit)
    protocol=json.loads((run/'protocol.json').read_text(encoding='utf8'))
    audit=json.loads(audit_path.read_text(encoding='utf8'))
    auditor=Path(__file__).with_name('audit_prm_rollouts.py')
    if (audit.get('complete') is not True or audit.get('prefixes')!=4297 or audit.get('expected_prefixes')!=4297 or
        audit.get('counts',{}).get('continuaciones')!=34376 or len(audit.get('files_sha256',{}))!=4297 or
        audit.get('source_sha256')!=digest(source) or audit.get('protocol_sha256')!=digest(run/'protocol.json') or
        audit.get('audit_code_sha256')!=digest(auditor) or protocol.get('problems')!=300 or protocol.get('rollouts')!=8):
        raise ValueError('Se requiere la auditoría íntegra de la campaña y su fuente')
    if not portable(protocol) or not portable(audit):raise ValueError('Metadatos contienen ruta local o entorno')
    names=sorted(audit['files_sha256'])
    if any(Path(name).name!=name or not name.startswith('p') or not name.endswith('.json') for name in names):
        raise ValueError('Nombre de registro no portable')
    out=Path(args.output);target=Path(args.manifest)
    if out.resolve()==target.resolve():raise ValueError('ZIP y manifiesto necesitan destinos distintos')
    if out.exists() or target.exists():raise FileExistsError('Usa destinos nuevos para no sobrescribir publicaciones')
    out.parent.mkdir(parents=True,exist_ok=True);target.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='prm-portable-',dir=out.parent) as temp:
        temp=Path(temp);archive=temp/'checkpoints.zip'
        meta={'scope':'300 problemas, 4297 prefijos y 34376 continuaciones; no contiene pesos ni cachés.',
              'protocol_sha256':digest(run/'protocol.json'),'source_sha256':digest(source),
              'audit_sha256':digest(audit_path),'producer_sha256':protocol['code_sha256'],
              'prefixes':4297,'continuations':34376,'records_sha256':audit['files_sha256'],
              'source_note':'El corpus de entrada se distribuye por separado como orm_train_hf_b256.jsonl.gz.',
              'reproducibility_note':'Se preservan textos exactos; vLLM no garantiza regeneración bit a bit con las mismas semillas.'}
        with zipfile.ZipFile(archive,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
            def write(name,raw):
                info=zipfile.ZipInfo(name,date_time=(1980,1,1,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED
                z.writestr(info,raw,compresslevel=6)
            write('protocol.json',(run/'protocol.json').read_bytes())
            for name in names:
                path=run/name;raw=path.read_bytes()
                if hashlib.sha256(raw).hexdigest()!=audit['files_sha256'][name]:raise ValueError('Prefijo alterado después de la auditoría')
                if not portable(json.loads(raw)):raise ValueError(f'Datos no portables: {name}')
                write(name,raw)
            write('audit.json',audit_path.read_bytes())
            write('archive_manifest.json',json.dumps(meta,ensure_ascii=False,sort_keys=True,indent=2).encode('utf8'))
        restored=temp/'restored';restored.mkdir()
        with zipfile.ZipFile(archive) as z:
            if z.testzip() is not None or set(z.namelist())!=set(names)|{'protocol.json','audit.json','archive_manifest.json'}:
                raise ValueError('Archivo comprimido incompleto')
            z.extractall(restored)
        env=os.environ.copy();helpers=str(Path(__file__).resolve().parents[1]/'l05')
        env['PYTHONPATH']=helpers+os.pathsep+env.get('PYTHONPATH','');env['PYTHONDONTWRITEBYTECODE']='1'
        check=temp/'restored-audit.json'
        completed=subprocess.run([sys.executable,str(auditor),'--run',str(restored),'--samples',str(source),'--output',str(check)],
                                 env=env,capture_output=True,text=True,encoding='utf8',errors='replace')
        if completed.returncode:raise RuntimeError('Falló auditoría de restauración: '+completed.stderr[-2000:])
        restored_audit=json.loads(check.read_text(encoding='utf8'))
        if (restored_audit.get('files_sha256')!=audit['files_sha256'] or restored_audit.get('counts')!=audit['counts'] or
            restored_audit.get('protocol_sha256')!=audit['protocol_sha256'] or restored_audit.get('complete') is not True):
            raise ValueError('Restauración no reproduce la auditoría')
        restored_sha=digest(check);packed_sha=digest(archive);size=archive.stat().st_size
        os.replace(archive,out)
    manifest={'archive_sha256':packed_sha,'archive_bytes':size,'entries':4300,'prefixes':4297,
              'continuations':34376,'restored_audit_sha256':restored_sha,
              'source_sha256':digest(source),'original_audit_sha256':digest(audit_path),'protocol_sha256':digest(run/'protocol.json'),
              'pack_code_sha256':digest(__file__),'restored_and_reaudited':True,
              'note':'Sin rutas locales, logs ni pesos; la fuente de entrada se distribuye por separado.'}
    temp_manifest=target.with_suffix(target.suffix+'.tmp')
    temp_manifest.write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8');os.replace(temp_manifest,target)
    print('ZIP portable, restauración y auditoría completas:',size,'bytes;',packed_sha)

if __name__=='__main__':main()
