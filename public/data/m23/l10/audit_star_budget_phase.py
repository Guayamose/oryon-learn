"""Audita una ronda presupuestada de Countdown sin resumir aciertos de prueba."""
import argparse,hashlib,json
from pathlib import Path
from transformers import AutoTokenizer
import countdown,star_local as star,star_vllm_phases as old,star_countdown_budget_vllm as b

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--run',required=True);ap.add_argument('--model-path',required=True);ap.add_argument('--round',type=int,choices=range(3),required=True);ap.add_argument('--output',required=True);args=ap.parse_args()
 root=Path(args.run);base=Path(args.model_path);p=b.read(root/'protocol.json');train,test=countdown.make_tasks(300,200)
 req={'family':'countdown','variant':'fewshot-train-budget7200-v1','revision':star.REV,'model_sha256':old.MODEL_SHA,'code_sha256':star.digest(b.__file__),
      'helper_sha256':star.digest(old.__file__),'countdown_sha256':star.digest(countdown.__file__),'training_code_sha256':star.digest(star.__file__),
      'train_tasks_sha256':b.digest_data(train),'test_tasks_sha256':b.digest_data(test),'train_sample_budget':7200,
      'demo_text_sha256':hashlib.sha256(b.DEMO.encode()).hexdigest(),'seed_rule':old.SEED_RULE,'train_count':300,'test_count':200,'rounds':3,
      'max_primary_per_problem':8,'max_rationalizations_per_problem':1,'max_examples_per_problem':2,'internal_test_samples_per_problem':8}
 if base.name!=star.REV or star.digest(base/'model.safetensors')!=old.MODEL_SHA or any(p.get(k)!=v for k,v in req.items()):raise ValueError('Fuentes o protocolo incompatibles')
 names=('config.json','generation_config.json','tokenizer.json','tokenizer_config.json','vocab.json','merges.txt')
 if p['model_metadata_sha256']!={n:star.digest(base/n) for n in names}:raise ValueError('Metadatos de modelo alterados')
 tok=AutoTokenizer.from_pretrained(base,local_files_only=True);current=b.policy(root,args.round);used=b.prior_spend(root,train,args.round,tok);hashes={}
 for i,task in enumerate(test):
  file=root/f'test-{args.round}-{i:04d}.json';row=b.read(file);b.validate_group(row,task,args.round,'test',i,tok,current=current);hashes[file.name]=star.digest(file)
 primary=rational=groups=0
 for i in range(300):
  file=root/f'train-{args.round}-{i:04d}.json'
  if file.exists():
   row=b.read(file);primary+=len(row['samples']);rational+=len(row['rationalizations']);groups+=1;hashes[file.name]=star.digest(file)
 if (args.round<2 and groups!=300) or (args.round==2 and used!=7200):raise ValueError('Ronda no completada')
 examples=b.selected(root,args.round,train);dataset=root/f'training-{args.round}.json'
 if dataset.exists() and b.read(dataset)!=examples:raise ValueError('Ejemplos alterados')
 if not dataset.exists():star.save_json(dataset,examples)
 report={'scope':'Identidad, prompts, muestras y saldo; no resume aciertos de test.','round':args.round,'groups_train':groups,'primary_samples':primary,
         'rationalizations':rational,'logical_samples_used_all_rounds':used,'remaining_budget':7200-used,'sft_examples':len(examples),
         'training_sha256':star.digest(dataset),'protocol_sha256':star.digest(root/'protocol.json'),'group_sha256':hashes,'audit_code_sha256':star.digest(__file__)}
 output=Path(args.output);output.parent.mkdir(parents=True,exist_ok=True);output.write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
 print('Fase presupuestada',args.round,'validada:',groups,'grupos,',primary,'primarias,',rational,'racionalizaciones;',len(examples),'ejemplos SFT')
if __name__=='__main__':main()
