"""Preparar primera selección LJSpeech 1.1 a partir de un archivo verificado."""
import argparse,hashlib,json,tarfile
from pathlib import Path

EXPECTED='be1a30453f28eb8dd26af4101ae40cbf2c50413b1bb21936cbcdc6fae3de8aa5'

def main():
    p=argparse.ArgumentParser();p.add_argument('--archive',required=True);p.add_argument('--out',required=True);args=p.parse_args()
    archive=Path(args.archive);root=Path(args.out);root.mkdir(parents=True,exist_ok=True);target=root/'subset';target.mkdir(exist_ok=True)
    h=hashlib.sha256()
    with archive.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    if h.hexdigest()!=EXPECTED:raise ValueError('SHA-256 del archivo no coincide con LJSpeech 1.1')
    ids=[];meta=None
    with tarfile.open(archive,'r|bz2') as tar:
        for item in tar:
            parts=Path(item.name).parts
            if item.name=='LJSpeech-1.1/metadata.csv' and item.isfile():meta=tar.extractfile(item).read().decode('utf8')
            elif len(ids)<1100 and len(parts)==3 and parts[:2]==('LJSpeech-1.1','wavs') and item.isfile() and parts[-1].endswith('.wav'):
                data=tar.extractfile(item).read();(target/parts[-1]).write_bytes(data);ids.append(parts[-1][:-4])
            if len(ids)==1100 and meta is not None:break
    if len(ids)!=1100 or meta is None:raise ValueError('faltan WAV o metadatos')
    transcripts={line.split('|',2)[0]:line.split('|',2)[2] for line in meta.splitlines() if line.count('|')>=2}
    if not all(k in transcripts for k in ids):raise ValueError('faltan transcripciones')
    contract={'source':'LJSpeech-1.1, dominio público según el proveedor','archive_sha256':EXPECTED,
       'selection':'primeros 1100 wav en orden del archivo','train':ids[:1000],'validation':ids[1000:1050],'test':ids[1050:],
       'transcripts':{k:transcripts[k] for k in ids}}
    (root/'subset-manifest.json').write_text(json.dumps(contract,ensure_ascii=False,indent=2),encoding='utf8')
    print('train',1000,'validación',50,'test',50,flush=True)

if __name__=='__main__':main()
