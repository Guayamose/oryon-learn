"""Exporta STaR GSM sin pesos base y reaudita la restauración antes de publicar."""
import argparse,hashlib,json,subprocess,sys,zipfile
from pathlib import Path

def sha(data):return hashlib.sha256(data).hexdigest()
def digest(path):return sha(Path(path).read_bytes())

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--audit',required=True);ap.add_argument('--model-path',required=True)
 ap.add_argument('--train-records',required=True);ap.add_argument('--test-samples',required=True);ap.add_argument('--output',required=True);ap.add_argument('--restore',required=True);args=ap.parse_args()
 run=Path(args.run);audit=json.loads(Path(args.audit).read_text(encoding='utf8'));out=Path(args.output);restore=Path(args.restore)
 if out.exists() or restore.exists():raise FileExistsError('Usa destinos nuevos')
 if audit.get('protocol_sha256')!=digest(run/'protocol.json') or audit.get('auditor_sha256')!=digest(Path(__file__).with_name('audit_star_gsm8k_vllm.py')) or audit.get('costs',{}).get('primary_train_samples')!=7200 or len(audit.get('group_sha256',{}))!=1700:raise ValueError('Auditoría incompatible')
 files={}
 def add(rel):files['run/'+str(rel).replace('\\','/')]=(run/rel).read_bytes()
 add('protocol.json')
 for r in range(4):
  add(f'summary-{r}.json')
  for i in range(200):
   rel=f'test-{r}-{i:04d}.json';add(rel)
   if sha(files['run/'+rel])!=audit['group_sha256'].get(rel):raise ValueError('Test alterado')
  if r<3:
   add(f'training-{r}.json')
   for i in range(300):
    rel=f'train-{r}-{i:04d}.json';add(rel)
    if sha(files['run/'+rel])!=audit['group_sha256'].get(rel):raise ValueError('Train alterado')
 configs={}
 for r in (1,2,3):
  directory=run/f'adapter-{r}'
  for name in ('adapter_model.safetensors','run_config.json','completed.json'):add(Path(f'adapter-{r}')/name)
  original=(directory/'adapter_config.json').read_bytes();config=json.loads(original);config['base_model_name_or_path']='Qwen/Qwen2.5-0.5B-Instruct'
  portable=json.dumps(config,ensure_ascii=False,indent=2).encode('utf8');files[f'run/adapter-{r}/adapter_config.json']=portable
  configs[str(r)]={'original_sha256':sha(original),'portable_sha256':sha(portable)}
 for row in audit['phase_timings']:
  rel='phase-timings/'+row['file'];add(rel)
  if sha(files['run/'+rel])!=row['sha256']:raise ValueError('Tiempo alterado')
 files['audit-original.json']=Path(args.audit).read_bytes()
 banned=('/mnt/c/Users/','C:\\Users\\','/home/Guayamose/','site-packages')
 for name,value in files.items():
  if name.endswith('.json') and any(x.lower() in value.decode('utf8').lower() for x in banned):raise ValueError('Ruta local en '+name)
 manifest={'scope':'1700 grupos, tres adaptadores y tiempos; sin pesos base ni registros de entorno.',
           'base_model':'Qwen/Qwen2.5-0.5B-Instruct','base_revision':'7ae557604adf67be50417f59c2c2f167def9a775',
           'config_change':'Solo base_model_name_or_path se sustituyó por el identificador público.',
           'adapter_config_hashes':configs,'members_sha256':{k:sha(v) for k,v in files.items()}}
 files['manifest.json']=json.dumps(manifest,ensure_ascii=False,indent=2).encode('utf8')
 out.parent.mkdir(parents=True,exist_ok=True);part=out.with_suffix(out.suffix+'.partial')
 if part.exists():raise FileExistsError('Ya existe temporal previo')
 with zipfile.ZipFile(part,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
  for name,blob in files.items():z.writestr(name,blob)
 restore.mkdir(parents=True)
 with zipfile.ZipFile(part) as z:
  if z.testzip() or set(z.namelist())!=set(files):raise ValueError('ZIP incorrecto')
  z.extractall(restore)
 for name,blob in files.items():
  if digest(restore/name)!=sha(blob):raise ValueError('Restauración alterada')
 subprocess.run([sys.executable,str(Path(__file__).with_name('audit_star_gsm8k_vllm.py')),'--run',str(restore/'run'),
  '--model-path',args.model_path,'--train-records',args.train_records,'--test-samples',args.test_samples,'--output',str(restore/'restored-audit.json')],check=True)
 part.replace(out);print('STaR portable restaurado y auditado:',out,'SHA256',digest(out),'bytes',out.stat().st_size)

if __name__=='__main__':main()
