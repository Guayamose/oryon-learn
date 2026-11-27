"""Ocho problemas train con GRPOTrainer 1.19; no sustituye campaña completa."""
import hashlib
import importlib.metadata
import importlib.util
import json
import os
import sys
import time
from pathlib import Path

import torch
from datasets import Dataset
from transformers import TrainerCallback
from trl import GRPOConfig, GRPOTrainer
import trl.trainer.utils as trl_utils
import trl.kernels.chunked_logprob as trl_chunked

source=Path(__file__).with_name('grpo.py')
spec=importlib.util.spec_from_file_location('own_grpo',source)
lab=importlib.util.module_from_spec(spec);spec.loader.exec_module(lab)
OUT=Path(os.environ.get('P08_GRPO_DIR', 'p08-grpo')) / 'trl-corto'
OUT.mkdir(parents=True,exist_ok=True)
PROTOCOL=Path(__file__).with_name('diagnostico-protocolo.json')

def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()

class MemoryProfile(TrainerCallback):
 def on_step_end(self,args,state,control,**kwargs):
  if state.global_step in (1,2,16):
   torch.cuda.synchronize()
   print('TRL perfil',json.dumps({'step':state.global_step,'allocated_peak':torch.cuda.max_memory_allocated(),
     'reserved_peak':torch.cuda.max_memory_reserved(),'device_free_total':torch.cuda.mem_get_info()}),flush=True)

def main():
 if importlib.metadata.version('trl')!='1.19.0':raise RuntimeError('Ensayo fijado a TRL 1.19.0')
 if (OUT/'result.json').exists():raise FileExistsError('El resultado existe')
 if sys.platform=='win32':
  trl_utils.is_triton_available=lambda:False
  trl_chunked._TRITON_AVAILABLE=False
 protocol=json.loads(PROTOCOL.read_text(encoding='utf8'))
 indices=protocol['indices']
 rows=[]
 questions=[]
 for index in indices:
  row=lab.dataset['train'][index];questions.append(row['question'])
  text=(row['question']+'\nSolve the problem. End with exactly one numeric final answer in '
        '<respuesta>number</respuesta> and write nothing after the closing tag.')
  rows.append({'prompt':[{'role':'user','content':text}], 'gold':str(lab.verifier.gsm_gold(row['answer'])),
               'gsm_index':index})
 if hashlib.sha256(json.dumps(questions,ensure_ascii=False,separators=(',',':')).encode('utf8')).hexdigest()!=protocol['questions_sha256']:
  raise ValueError('Los ocho problemas han cambiado')
 def unpack(completion):return completion[-1]['content'] if isinstance(completion,list) else completion
 def format_reward(completions,gold,**kwargs):
  return [float(lab.verifier.verify(unpack(c),lab.verifier.number(g))['format']) for c,g in zip(completions,gold)]
 def correct_reward(completions,gold,**kwargs):
  return [float(lab.verifier.verify(unpack(c),lab.verifier.number(g))['correct']) for c,g in zip(completions,gold)]
 config=GRPOConfig(output_dir=str(OUT/'trainer'),per_device_train_batch_size=1,gradient_accumulation_steps=4,
  num_generations=4,max_completion_length=128,max_steps=16,learning_rate=1e-6,lr_scheduler_type='constant',
  weight_decay=0.,max_grad_norm=1.,beta=.02,epsilon=.2,
  num_iterations=2,temperature=1.,top_p=1.,top_k=0,repetition_penalty=1.,scale_rewards='group',loss_type='bnpo',
  reward_weights=[.1,1.],logging_steps=1,save_steps=16,report_to='none',seed=0,bf16=True,
  gradient_checkpointing=False,remove_unused_columns=False)
 torch.manual_seed(0)
 policy=lab.load(True)
 class TracedGRPOTrainer(GRPOTrainer):
  def _generate_and_score_completions(self,inputs):
   generated=super()._generate_and_score_completions(inputs)
   entry={'indices':[row['gsm_index'] for row in inputs]}
   with (OUT/'rollout-indices.jsonl').open('a',encoding='utf8') as file:
    file.write(json.dumps(entry)+'\n');file.flush();os.fsync(file.fileno())
   return generated
 trainer=TracedGRPOTrainer(model=policy,reward_funcs=[format_reward,correct_reward],args=config,
                     train_dataset=Dataset.from_list(rows),processing_class=lab.tok,callbacks=[MemoryProfile()])
 if 'ref' not in trainer.model.peft_config:raise RuntimeError('TRL no construyó referencia SFT congelada')
 for name,param in trainer.model.named_parameters():
  if '.default.' in name:
   ref=trainer.model.get_parameter(name.replace('.default.','.ref.'))
   if ref.requires_grad or not torch.equal(param.detach(),ref.detach()):
    raise RuntimeError('La referencia no es una copia congelada del adaptador SFT')
 torch.cuda.synchronize()
 print('TRL memoria tras carga',json.dumps({'allocated':torch.cuda.memory_allocated(),
    'reserved':torch.cuda.memory_reserved(),'device_free_total':torch.cuda.mem_get_info()}),flush=True)
 torch.cuda.reset_peak_memory_stats();started=time.perf_counter()
 output=trainer.train()
 torch.cuda.synchronize();elapsed=time.perf_counter()-started
 traces=[json.loads(line) for line in (OUT/'rollout-indices.jsonl').read_text(encoding='utf8').splitlines()]
 manifest={'model':lab.MODEL,'revision':lab.REV,'sft_sha256':sha(lab.ADAPTER/'adapter_model.safetensors'),
  'dataset_revision':lab.DATA_REV,'train_indices':indices,'protocol_sha256':sha(PROTOCOL),'script_sha256':sha(Path(__file__)),
  'own_script_sha256':sha(source),'trl':importlib.metadata.version('trl'),'torch':torch.__version__,
  'seed':0,'steps':trainer.state.global_step,'requested_steps':16,'rollout_indices':traces,
  'group':4,'beta':.02,'max_new_tokens':128,'loss_type':'bnpo','seconds':elapsed,
  'allocated_peak':torch.cuda.max_memory_allocated(),'reserved_peak':torch.cuda.max_memory_reserved(),
  'normalization':'TRL muestral, epsilon 1e-4; el prototipo propio usa población y 1e-8',
  'backend':'fallback PyTorch en Windows' if sys.platform=='win32' else 'TRL predeterminado',
  'scope':'ensayo corto; no es la campaña ni una prueba de mejora',
  'train_metrics':output.metrics,'history':trainer.state.log_history}
 (OUT/'result.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding='utf8')
 print(json.dumps(manifest,ensure_ascii=False,indent=2),flush=True)

if __name__=='__main__':main()
