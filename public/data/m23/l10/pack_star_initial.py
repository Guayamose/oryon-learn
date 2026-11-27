"""Conserva separadamente el primer intento Countdown, sin pesos ni rutas locales."""
import argparse,hashlib,json,zipfile
from pathlib import Path
def sha(blob):return hashlib.sha256(blob).hexdigest()
def main():
 p=argparse.ArgumentParser()
 for n in ('run','audit','output','restore'):p.add_argument('--'+n,required=True)
 a=p.parse_args();root=Path(a.run);out=Path(a.output);restore=Path(a.restore)
 if out.exists() or restore.exists():raise FileExistsError('Destinos ya existentes')
 audit=json.loads(Path(a.audit).read_text(encoding='utf8'))
 if (audit['train_groups'],audit['test_groups'],audit['primary_train_samples'],audit['sft_examples'])!=(300,200,2400,0):raise ValueError('Auditoría incompatible')
 files={'audit-original.json':Path(a.audit).read_bytes()}
 for name,h in audit['group_sha256'].items():
  blob=(root/name).read_bytes()
  if sha(blob)!=h:raise ValueError('Grupo alterado')
  files['run/'+name]=blob
 for name,h in [('protocol.json',audit['protocol_sha256']),('training-0.json',audit['training_file_sha256'])]:
  blob=(root/name).read_bytes()
  if sha(blob)!=h:raise ValueError('Contrato alterado')
  files['run/'+name]=blob
 rows=[json.loads(v) for k,v in files.items() if k.startswith('run/train-0-')]
 if len(rows)!=300 or sum(len(r['samples']) for r in rows)!=2400 or sum(len(r['rationalizations']) for r in rows)!=300:raise ValueError('Coste inicial incompatible')
 for name,blob in files.items():
  if any(x.lower() in blob.decode('utf8').lower() for x in ('/mnt/c/Users/','C:\\\\Users\\\\','/home/Guayamose/','site-packages')):raise ValueError('Ruta local: '+name)
 manifest={'scope':'Primer intento, sin ejemplo de formato: 2400 primarias, 300 racionalizaciones, 1600 test; no incluye pesos.','members_sha256':{k:sha(v) for k,v in files.items()}}
 files['manifest.json']=json.dumps(manifest,ensure_ascii=False,indent=2).encode('utf8');out.parent.mkdir(parents=True,exist_ok=True)
 tmp=out.with_suffix(out.suffix+'.partial')
 if tmp.exists():raise FileExistsError('Temporal anterior')
 with zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
  for name,blob in files.items():z.writestr(name,blob)
 restore.mkdir(parents=True)
 with zipfile.ZipFile(tmp) as z:
  if z.testzip() or set(z.namelist())!=set(files):raise ValueError('ZIP corrupto')
  z.extractall(restore)
 for name,blob in files.items():
  if sha((restore/name).read_bytes())!=sha(blob):raise ValueError('Restauración incorrecta')
 tmp.replace(out);print('Intento inicial restaurado:',sha(out.read_bytes()),out.stat().st_size)
if __name__=='__main__':main()
