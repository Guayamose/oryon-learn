"""Audita presupuesto STaR, políticas y datos sin elegir resultados de prueba."""
import argparse,json,math
from pathlib import Path
from transformers import AutoTokenizer
import countdown,star_local as star,star_countdown_budget_vllm as b

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--model-path',required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
 root=Path(args.run);base=Path(args.model_path);train,test=countdown.make_tasks(300,200);p=b.read(root/'protocol.json')
 if p!=b.specification(base,train,test):raise ValueError('Protocolo, código o fuentes incompatibles')
 tok=AutoTokenizer.from_pretrained(base,local_files_only=True);used=b.prior_spend(root,train,3,tok)
 if used!=b.BUDGET:raise ValueError('No se agotaron 7200 muestras train persistidas')
 costs={'primary_train_samples':0,'rationalizations':0,'primary_train_tokens_out':0,'rationalization_tokens_out':0,
        'train_seconds':0.,'rationalization_seconds':0.,'internal_test_samples':0,'internal_test_tokens_out':0,'internal_test_seconds':0.,'sft_seconds':0.}
 hashes={};rounds=[]
 for r in range(4):
  current=b.policy(root,r)
  for i,task in enumerate(test):
   file=root/f'test-{r}-{i:04d}.json';row=b.read(file);b.validate_group(row,task,r,'test',i,tok,current=current)
   costs['internal_test_samples']+=len(row['samples']);costs['internal_test_tokens_out']+=sum(s['tokens_out'] for s in row['samples']);costs['internal_test_seconds']+=row['seconds'];hashes[file.name]=star.digest(file)
  if r==3:continue
  groups=0
  for i in range(300):
   file=root/f'train-{r}-{i:04d}.json'
   if not file.exists():continue
   row=b.read(file);groups+=1;costs['primary_train_samples']+=len(row['samples']);costs['rationalizations']+=len(row['rationalizations'])
   costs['primary_train_tokens_out']+=sum(s['tokens_out'] for s in row['samples']);costs['rationalization_tokens_out']+=sum(s['tokens_out'] for s in row['rationalizations'])
   costs['train_seconds']+=row['seconds'];costs['rationalization_seconds']+=row['rationalization_seconds'];hashes[file.name]=star.digest(file)
  marker=b.read(root/f'policy-{r+1}.json');examples=b.read(root/f'training-{r}.json')
  if marker['updated']:
   elapsed=b.read(root/f'adapter-{r+1}'/'completed.json')['seconds']
   if not isinstance(elapsed,(int,float)) or not math.isfinite(elapsed) or elapsed<0:raise ValueError('Tiempo SFT inválido')
   costs['sft_seconds']+=elapsed
  rounds.append({'round':r,'train_groups':groups,'sft_examples':len(examples),'updated':marker['updated'],'policy':b.policy(root,r+1),
                 'logical_samples_used':marker['logical_samples_used'],'training_sha256':star.digest(root/f'training-{r}.json'),'policy_marker_sha256':star.digest(root/f'policy-{r+1}.json')})
 if costs['primary_train_samples']+costs['rationalizations']!=7200 or costs['internal_test_samples']!=6400:raise ValueError('Presupuestos incompatibles')
 times=[]
 for file in sorted((root/'phase-timings').glob('*.json')):
  row=b.read(file)
  if row.get('action') not in ('generate-round','train') or type(row.get('wall_seconds')) not in (int,float) or not math.isfinite(row['wall_seconds']) or row['wall_seconds']<0 or not isinstance(row.get('completed'),bool):raise ValueError('Tiempo de fase incompatible')
  times.append({'file':file.name,'sha256':star.digest(file),**row})
 expected={('generate-round',r) for r in range(4)}|{('train',r) for r in range(3)}
 if not expected.issubset({(x['action'],x['round']) for x in times if x['completed']}):raise ValueError('Faltan fases terminadas')
 report={'scope':'Auditoría de identidad, saldo, políticas y costes; no resume aciertos de prueba ni verifica razonamientos.',
         'protocol_sha256':star.digest(root/'protocol.json'),'auditor_sha256':star.digest(__file__),'costs':costs,'rounds':rounds,
         'group_sha256':hashes,'phase_timings':times,'timing_note':'Pared repartida entre solicitudes con concurrencia; no equivale a tiempo exclusivo de GPU. El trabajo perdido en interrupciones no se conoce.'}
 output=Path(args.output);output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
 print('Auditoría Countdown: 7200 muestras train persistidas, 6400 test internos,',sum(x['updated'] for x in rounds),'ajustes')
if __name__=='__main__':main()
