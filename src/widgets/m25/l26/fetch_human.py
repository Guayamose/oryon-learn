"""Descarga entradas seleccionadas de HumanBody-NS mediante rangos HTTP.

Necesita human_manifest.json junto al script. Comprueba tamaño, CRC y SHA-256;
si cambia el archivo remoto, falla explícitamente. Uso: python fetch_human.py --out datos
"""
import argparse, hashlib, json, struct, urllib.request, zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

parser=argparse.ArgumentParser();parser.add_argument('--out',default='datos_humanos');args=parser.parse_args()
manifest=json.loads(Path(__file__).with_name('human_manifest.json').read_text(encoding='utf-8'))
root=Path(args.out)


def fetch(entry):
    target=root/entry['name'];target.parent.mkdir(parents=True,exist_ok=True)
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest()==entry['sha256']: return
    start=entry['offset'];end=start+entry['compressed']+1023
    req=urllib.request.Request(manifest['source'],headers={'Range':f'bytes={start}-{end}'})
    with urllib.request.urlopen(req,timeout=120) as response:
        if response.status!=206:raise ValueError('El servidor no respetó el rango')
        blob=response.read()
    h=struct.unpack_from('<IHHHHHIIIHH',blob)
    if h[0]!=0x04034b50:raise ValueError('Cabecera ZIP incorrecta')
    p=30+h[-2]+h[-1];packed=blob[p:p+entry['compressed']]
    data=zlib.decompress(packed,-15) if entry['method']==8 else packed
    if len(data)!=entry['size'] or zlib.crc32(data)!=entry['crc'] or hashlib.sha256(data).hexdigest()!=entry['sha256']:
        raise ValueError('Integridad incorrecta: '+entry['name'])
    target.write_bytes(data)


if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=8) as pool:
        for i,_ in enumerate(pool.map(fetch,manifest['files']),1):
            if i%10==0: print('verificados',i,'/',len(manifest['files']),flush=True)
