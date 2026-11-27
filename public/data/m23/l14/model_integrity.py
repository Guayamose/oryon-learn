"""Comprueba SHA de fragmentos una vez y detecta cambios en reanudaciones.

La identidad de archivo no demuestra qué pesos cargó el servidor; conserva
el log de arranque y el probe por separado. Si cambian tamaño, fecha o inode,
no se utiliza el manifiesto. No evita una alteración deliberada que falsifique
esos metadatos: vuelve a calcular los SHA cuando necesites una nueva atestación.
"""
import argparse
import hashlib
import json
from pathlib import Path


def identity(path):
    path=Path(path).resolve();stat=path.stat()
    return {'path':str(path),'size':stat.st_size,'mtime_ns':stat.st_mtime_ns,
            'device':stat.st_dev,'inode':stat.st_ino}


def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()


def create(paths,destination):
    destination=Path(destination)
    if destination.exists():raise FileExistsError(destination)
    files=[]
    for path in paths:
        before=identity(path);sha=digest(path);after=identity(path)
        if before!=after:raise RuntimeError('el archivo cambió durante la lectura')
        files.append({**before,'sha256':sha})
    destination.write_text(json.dumps({'version':1,'files':files},indent=2),encoding='utf8')
    return files


def verify(paths,manifest):
    obj=json.loads(Path(manifest).read_text(encoding='utf8'))
    if obj.get('version')!=1 or len(obj.get('files',[]))!=len(paths):raise ValueError('manifiesto inválido')
    result={}
    for path,entry in zip(paths,obj['files']):
        if identity(path)!={k:entry[k] for k in ('path','size','mtime_ns','device','inode')}:
            raise ValueError('el archivo cambió desde la verificación SHA')
        sha=entry.get('sha256')
        if not isinstance(sha,str) or len(sha)!=64:raise ValueError('SHA inválido')
        result[Path(path).name]=sha
    return result


if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--output',required=True);ap.add_argument('paths',nargs='+')
    args=ap.parse_args();print(json.dumps(create(args.paths,args.output),indent=2))
