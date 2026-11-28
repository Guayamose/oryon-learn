import {useEffect, useState} from 'react';
import {Widget, Segmented, Readout, num} from '@/widgets/kit';

type Metric='success'|'tokens'|'seconds';
type Condition={accuracy:number;mean_tokens:number;mean_seconds:number};
type Contrast={difference_plan_minus_react:number;bootstrap_95:[number,number]};
type Result={model:string;revision:string;device:string;n_tasks:number;n_families:number;conditions:{react:Condition;plan:Condition};
 paired_outcomes:Partial<Record<'ambos'|'solo_react'|'solo_plan'|'ninguno',number>>;
 paired_contrasts:Record<Metric,Contrast>};

function valid(value:unknown):value is Result{
 if(!value || typeof value!=='object')return false;
 const r=value as Result;
 if(r.model!=='Qwen/Qwen2.5-0.5B-Instruct' || r.revision!=='7ae557604adf67be50417f59c2c2f167def9a775' ||
  r.device!=='cpu' || r.n_tasks!==60 || r.n_families!==8 || !r.conditions || !r.paired_contrasts || !r.paired_outcomes)return false;
 const paired=['ambos','solo_react','solo_plan','ninguno'] as const;
 if(!paired.every(k=>Number.isInteger(r.paired_outcomes[k]??0) && (r.paired_outcomes[k]??0)>=0) ||
  paired.reduce((n,k)=>n+(r.paired_outcomes[k]??0),0)!==60)return false;
 for(const name of ['react','plan'] as const){
  const x=r.conditions[name];
  if(!x || !Number.isFinite(x.accuracy) || x.accuracy<0 || x.accuracy>1 ||
   !Number.isFinite(x.mean_tokens) || x.mean_tokens<0 || !Number.isFinite(x.mean_seconds) || x.mean_seconds<0)return false;
 }
 return (['success','tokens','seconds'] as const).every(k=>{
  const c=r.paired_contrasts[k];
  return c && Number.isFinite(c.difference_plan_minus_react) && Array.isArray(c.bootstrap_95) &&
   c.bootstrap_95.length===2 && c.bootstrap_95.every(Number.isFinite) && c.bootstrap_95[0]<=c.bootstrap_95[1];
 });
}

/** Solo presenta el análisis completo de 60 parejas; no muestra datos simulados. */
export default function PlanResults({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const [result,setResult]=useState<Result|null>(null),[error,setError]=useState(false);
 const [metric,setMetric]=useState<Metric>('success');
 useEffect(()=>{
  let active=true;
  fetch('/data/m23/l15/plan-comparison-analysis.json').then(r=>{
   if(!r.ok)throw new Error('missing analysis');return r.json();
  }).then(data=>{if(!valid(data))throw new Error('invalid analysis');if(active)setResult(data);})
   .catch(()=>{if(active)setError(true);});
  return ()=>{active=false};
 },[]);
 const field=metric==='success'?'accuracy':metric==='tokens'?'mean_tokens':'mean_seconds';
 const unit=metric==='success'?'%':metric==='tokens'?' tokens':' s';
 const factor=metric==='success'?100:1;
 const format=(x:number)=>`${num(x*factor,metric==='success'?1:2)}${unit}`;
 const formatDifference=(x:number)=>metric==='success'?`${num(x*100,1)} pp`:format(x);
 const contrast=result?.paired_contrasts[metric];
 const max=result?Math.max(result.conditions.react[field],result.conditions.plan[field],metric==='success'?1:0.001):1;
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare the same 60 tasks. The interval resamples paired families and tasks; times depend on machine load." : "Compara las mismas 60 tareas. El intervalo remuestrea familias y tareas emparejadas; los tiempos dependen de la carga de la máquina."}
  onReset={()=>setMetric('success')}
  controls={<Segmented label={en ? "Measure" : "Medida"} value={metric} onChange={v=>setMetric(v as Metric)} options={[
   {value:'success',label:(en ? 'Success' : 'Éxito')},{value:'tokens',label:'Tokens'},{value:'seconds',label:(en ? 'Time' : 'Tiempo')}]}/>}
  readouts={contrast?<><Readout label="Plan − ReAct" value={formatDifference(contrast.difference_plan_minus_react)}/>
   <Readout label={en ? "95% paired bootstrap" : "Bootstrap pareado 95 %"} value={`${formatDifference(contrast.bootstrap_95[0])} ${en ? "to" : "a"} ${formatDifference(contrast.bootstrap_95[1])}`}/></>:undefined}>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   {!result?<p>{error?(en ? 'The complete campaign analysis is not yet available.' : 'El análisis completo de la campaña todavía no está disponible.'):(en ? 'Loading analysis…' : 'Cargando análisis…')}</p>:
    <><p>{en ? "Qwen2.5-0.5B-Instruct on CPU, 60 paired tasks from eight synthetic families." : "Qwen2.5-0.5B-Instruct en CPU, 60 tareas pareadas de ocho familias sintéticas."}</p>
     {(['react','plan'] as const).map(name=><div key={name} style={{marginBottom:'.8rem'}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:'.5rem'}}><span>{name==='react'?'ReAct':(en ? 'Plan and execute' : 'Planificar y ejecutar')}</span><span>{format(result.conditions[name][field])}</span></div>
      <div style={{height:16,background:'var(--surface-3)',borderRadius:4}}><div style={{width:`${100*result.conditions[name][field]/max}%`,height:'100%',background:name==='react'?'var(--viz-1)':'var(--viz-2)',borderRadius:4}}/></div>
     </div>)}
     <p>{en ? <>Of 60 pairs: both succeeded {result.paired_outcomes.ambos??0}, only ReAct {result.paired_outcomes.solo_react??0}, only the planner {result.paired_outcomes.solo_plan??0}, and neither {result.paired_outcomes.ninguno??0}.</> : <>De las 60 parejas: ambos acertaron {result.paired_outcomes.ambos??0}, solo ReAct {result.paired_outcomes.solo_react??0}, solo el planificador {result.paired_outcomes.solo_plan??0} y ninguno {result.paired_outcomes.ninguno??0}.</>}</p>
     <p>{en ? "Differences include each interface’s formats and prompts. The interval is conditional on these families and wall time is measured on a shared machine." : "Las diferencias incluyen los formatos y prompts de cada interfaz. El intervalo está condicionado a estas familias y el tiempo es de pared en una máquina compartida."}</p></>}
  </div>
 </Widget>;
}
