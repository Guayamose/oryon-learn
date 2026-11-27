"""Resume resultados pareados reales; no crea datos ni evalúa políticas."""
import hashlib,json,math
from pathlib import Path
from statistics import NormalDist

CASES=(('id','t','azul'),('id','t','naranja'),('new-l','l','azul'),('new-l','l','naranja'))
INSTRUCTIONS={('t','azul'):'Empuja la T hasta la meta azul',('t','naranja'):'Empuja la T hasta la meta naranja',('l','azul'):'Empuja la pieza en forma de L hasta la meta azul',('l','naranja'):'Empuja la pieza en forma de L hasta la meta naranja'}
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def wilson(k,n):
 z=NormalDist().inv_cdf(.975);p=k/n;d=1+z*z/n;m=(p+z*z/(2*n))/d;h=z*math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d
 return [max(0,m-h),min(1,m+h)]
def summarize(lora_root,text_root,seeds,expected_lora,expected_text,lora_prefix="lora-final-"):
 if len(seeds)!=50 or len(set(seeds))!=50:raise ValueError('Se requieren 50 semillas distintas')
 rows=[]
 for condition,shape,goal in CASES:
  lp=lora_root/f'{lora_prefix}{condition}-{goal}.json';tp=text_root/f'{shape}-{goal}.json'
  a=json.loads(lp.read_text(encoding='utf8'));b=json.loads(tp.read_text(encoding='utf8'));ac=a['contract'];bc=b['contract'];ar=a['records'];br=b['records']
  if (ac['checkpoint_sha256'],ac['policy_type'],ac['condition'],ac['goal'],ac['episodes'],ac['max_steps'],ac['chunk'],ac['executed_actions'])!=(expected_lora,'lora',condition,goal,50,300,16,8):raise ValueError('Contrato LoRA incorrecto')
  if (bc['checkpoint_sha256'],bc['shape'],bc['goal'],bc['instruction'],bc['episodes'],bc['max_steps'],bc['second_goal'],bc['trace_version'])!=(expected_text,shape,goal,INSTRUCTIONS[shape,goal],50,None,None,2):raise ValueError('Contrato de difusión incorrecto')
  if ac['seeds']!=seeds or bc['evaluation_seeds']!=seeds or [r['seed'] for r in ar]!=seeds or [r['seed'] for r in br]!=seeds:raise ValueError('Semillas u orden distintos')
  if any(not 1<=r['steps']<=300 or len(r['trace'])!=r['steps'] for r in br):raise ValueError('Traza de difusión incompleta')
  if any(not 1<=r['steps']<=300 or len(r['actions'])!=r['steps'] for r in ar):raise ValueError('Traza LoRA incompleta')
  acov=[float(r['coverage']) for r in ar];bcov=[float(r['trace'][-1]['coverage']) for r in br]
  if any(not math.isfinite(v) or not 0<=v<=1 for v in acov+bcov):raise ValueError('Cobertura fuera de rango')
  ak=sum(bool(r['success']) for r in ar);bk=sum(bool(r['success']) for r in br)
  if a['successes']!=ak or b['successes']!=bk or a['episodes']!=50 or b['episodes']!=50:raise ValueError('Recuento incoherente')
  only_a=sum(x['success'] and not y['success'] for x,y in zip(ar,br));only_b=sum(y['success'] and not x['success'] for x,y in zip(ar,br));n=only_a+only_b
  p=1. if n==0 else min(1.,2*sum(math.comb(n,k) for k in range(min(only_a,only_b)+1))/2**n)
  rows.append({'condition':condition,'shape':shape,'goal':goal,'lora_successes':ak,'diffusion_successes':bk,'episodes':50,'lora_wilson95':wilson(ak,50),'diffusion_wilson95':wilson(bk,50),'lora_mean_final_coverage':sum(acov)/50,'diffusion_mean_final_coverage':sum(bcov)/50,'lora_only':only_a,'diffusion_only':only_b,'paired_exact_p_unadjusted':p,'lora_file_sha256':sha(lp),'diffusion_file_sha256':sha(tp),'lora_device':ac['device'],'diffusion_device':bc['device_type']})
 return {'lora_checkpoint_sha256':expected_lora,'diffusion_checkpoint_sha256':expected_text,'seeds':seeds,'results':rows,'limitations':'Una semilla de ajuste por modelo; semillas emparejadas seleccionadas por geometría. Cambian forma y texto a la vez. Comprueba dispositivo y precisión de cada ejecución; arquitecturas, optimización y presupuestos son distintos; p sin ajuste por cuatro comparaciones.'}
if __name__=='__main__':
 import argparse
 p=argparse.ArgumentParser(description='Comparar por escena resultados completos de SmolVLA y difusión textual')
 p.add_argument('--lora-checkpoint',type=Path,required=True);p.add_argument('--text-checkpoint',type=Path,required=True)
 p.add_argument('--output',type=Path,default=Path('oryon-comparacion.json'))
 p.add_argument('--text-root',type=Path,default=Path('oryon-text-results'));p.add_argument('--lora-root',type=Path,default=Path('.'))
 p.add_argument('--lora-prefix',default='oryon-smolvla-');p.add_argument('--seeds',type=Path,required=True);a=p.parse_args()
 result=summarize(a.lora_root,a.text_root,json.loads(a.seeds.read_text(encoding='utf8')),sha(a.lora_checkpoint),sha(a.text_checkpoint),a.lora_prefix)
 a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf8');print(json.dumps(result['results'],ensure_ascii=False,indent=2))
