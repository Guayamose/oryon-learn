import {useEffect, useState} from 'react';
import {Widget, Select, Readout, pct} from '@/widgets/kit';

type Method='resample'|'binary'|'repair'|'reflexion';
type Step={raw:string;visible_pass:boolean;visible_feedback:{status:string;output:string};memory:string[]};
type Example={task_id:number;steps:Step[];success:boolean};
type Point={success:number;mean_prefix_tokens:number};
type Data={metadata:{model:string;model_revision:string;dataset_revision:string;expected_model_sha256:string[]};
 analysis:{n_tasks:number;conditions:Record<Method,{calls:Point[];budget_caps:Point[]}>};examples:Example[]};
type ReplayPoint={success:number;mean_spent_total:number;no_candidate:number};
type Replay={source_sha256:string;n_tasks:number;budget_grid:number[];conditions:Record<string,Record<Method,ReplayPoint>>};
const methods:Method[]=['resample','binary','repair','reflexion'];
const budgets=[256,512,768,1024,1536,2048,3072,4096];
const labels:Record<Method,string>={resample:'Remuestreo',binary:'Feedback binario',repair:'Reparación',reflexion:'Reflexión'};
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];

function valid(x:unknown):x is Data{
 if(!x || typeof x!=='object')return false;
 const d=x as Data;
 if(d.metadata?.model!=='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf' ||
  d.metadata.model_revision!=='bb5d59e06d9551d752d08b292a50eb208b07ab1f' ||
  d.metadata.dataset_revision!=='4bb6404fdc6cacfda99d4ac4205087b89d32030c' ||
  d.metadata.expected_model_sha256?.[0]!=='dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db' ||
  d.metadata.expected_model_sha256?.[1]!=='539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a' ||
  d.analysis?.n_tasks!==50 || !Array.isArray(d.examples) || d.examples.length!==50)return false;
 if(!methods.every(m=>{
  const c=d.analysis.conditions?.[m];
  return Array.isArray(c?.calls) && c.calls.length===5 && Array.isArray(c.budget_caps) && c.budget_caps.length===4 &&
   [...c.calls,...c.budget_caps].every(p=>Number.isFinite(p.success)&&p.success>=0&&p.success<=1 &&
    Number.isFinite(p.mean_prefix_tokens)&&p.mean_prefix_tokens>=0);
 }))return false;
 return d.examples.every(e=>Number.isInteger(e.task_id) && Array.isArray(e.steps) && e.steps.length>0 &&
  e.steps.every(s=>typeof s.raw==='string' && typeof s.visible_pass==='boolean' &&
   typeof s.visible_feedback?.status==='string' && typeof s.visible_feedback?.output==='string' &&
   Array.isArray(s.memory) && s.memory.every(text=>typeof text==='string')));
}

function validReplay(x:unknown):x is Replay{
 if(!x || typeof x!=='object')return false;
 const d=x as Replay;
 return d.source_sha256==='9d6432831dca3c7818a63d8666002e065e30c359c99e5b2a609572fdf248f363' &&
  d.n_tasks===50 && Array.isArray(d.budget_grid) && d.budget_grid.join(',')===budgets.join(',') &&
  budgets.every(b=>methods.every(m=>{
   const p=d.conditions?.[String(b)]?.[m];
   return !!p && Number.isFinite(p.success) && p.success>=0 && p.success<=1 &&
    Number.isFinite(p.mean_spent_total) && p.mean_spent_total>=0 && p.mean_spent_total<=b &&
    Number.isInteger(p.no_candidate) && p.no_candidate>=0 && p.no_candidate<=50;
  }));
}

/** Trazas reales y curvas del mismo protocolo MBPP de la lección 14. */
export default function ReflexionResults({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
 const [replay,setReplay]=useState<Replay|null>(null);
 const [task,setTask]=useState(''),[step,setStep]=useState('0'),[calls,setCalls]=useState('1');
 const [basis,setBasis]=useState('tokens'),[budget,setBudget]=useState('1024');
 useEffect(()=>{
  let active=true;
  Promise.all(['/data/m23/l14/mbpp-figure-data.json','/data/m23/l14/mbpp-budget-replay.json']
   .map(url=>fetch(url).then(r=>{if(!r.ok)throw new Error('missing');return r.json();})))
   .then(([value,simulation])=>{if(!valid(value)||!validReplay(simulation))throw new Error('invalid');
    if(active){setData(value);setReplay(simulation);}})
   .catch(()=>{if(active)setError(true);});
  return ()=>{active=false};
 },[]);
 const example=data?.examples.find(e=>String(e.task_id)===task) || data?.examples[0];
 const index=Math.min(Number(step),Math.max(0,(example?.steps.length || 1)-1)),current=example?.steps[index];
 return <Widget locale={locale} layout="bottom" hint={en?"Select a task and an attempt. Reflection uses additional calls; a common cap does not necessarily equalize tokens spent.":"Selecciona una tarea y un intento. La reflexión usa llamadas adicionales; el techo común no iguala necesariamente los tokens gastados."}
  onReset={()=>{setTask('');setStep('0');setCalls('1');setBasis('tokens');setBudget('1024');}}
  controls={<><Select label={en?"Compare by":"Comparar por"} value={basis} onChange={setBasis} options={[{value:'tokens',label:en?'Total token cap':'Techo total de tokens'},{value:'calls',label:en?'Call cap':'Techo de llamadas'}]}/>
   {basis==='tokens'
    ? <Select label={en?"Token cap":"Techo de tokens"} value={budget} onChange={setBudget} options={budgets.map(x=>({value:String(x),label:String(x)}))}/>
    : <Select label={en?"Call cap":"Techo de llamadas"} value={calls} onChange={setCalls} options={[1,2,3,4,5].map(x=>({value:String(x),label:String(x)}))}/>}
   {example && <><Select label={en?"MBPP task":"Tarea MBPP"} value={String(example.task_id)} onChange={v=>{setTask(v);setStep('0');}} options={data!.examples.map(e=>({value:String(e.task_id),label:String(e.task_id)}))}/>
    <Select label={en?"Reflection attempt":"Intento de reflexión"} value={String(index)} onChange={setStep} options={example.steps.map((_,i)=>({value:String(i),label:String(i+1)}))}/></>}</>}
  readouts={current?<Readout label={en?"Visible test":"Test visible"} value={current.visible_pass?(en?'pass':'pasa'):(en?'fail':'falla')}/>:undefined}>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   {!data||!replay?<p>{error?(en?'MBPP data or replay are unavailable.':'Los datos o el replay de MBPP no están disponibles.'):(en?'Loading analysis…':'Cargando análisis…')}</p>:
    <><p>{en?'Success on 50 MBPP tasks; the held-out test is applied after candidate generation.':'Éxito en 50 tareas MBPP; el test reservado se aplica tras generar los candidatos.'}</p>
     {methods.map((m,i)=>{const simulated=replay.conditions[budget][m];const measured=data.analysis.conditions[m].calls[Number(calls)-1];const value=basis==='tokens'?simulated.success:measured.success;return <div key={m} style={{marginBottom:'.7rem'}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:'.5rem'}}><span>{en?({resample:'Resampling',binary:'Binary feedback',repair:'Repair',reflexion:'Reflection'} as Record<Method,string>)[m]:labels[m]}</span><span>{pct(value)}</span></div>
      <div style={{height:14,background:'var(--surface-3)',borderRadius:4}}><div style={{width:`${100*value}%`,height:'100%',background:colors[i],borderRadius:4}}/></div>
      <div style={{fontSize:'.8rem',color:'var(--ink-2)'}}>{basis==='tokens'
       ? (en?`Mean simulated spending: ${Math.round(simulated.mean_spent_total)} tokens; no candidate: ${simulated.no_candidate}/50`:`Gasto medio simulado: ${Math.round(simulated.mean_spent_total)} tokens; sin candidato: ${simulated.no_candidate}/50`)
       : (en?`Mean observed prefix tokens: ${Math.round(measured.mean_prefix_tokens)}`:`Tokens medios del prefijo observado: ${Math.round(measured.mean_prefix_tokens)}`)}</div>
     </div>;})}
     {current && <><p><strong>{en?'Reflection memory:':'Memoria de reflexiones:'}</strong> {current.memory.length===0?(en?'There was no reflection before this attempt.':'No hubo reflexión antes de este intento.'):current.memory.join(' · ')}</p>
      <details><summary>{en?'Show candidate and visible feedback':'Ver candidato y feedback visible'}</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{current.raw}</pre>
       <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{current.visible_feedback.output}</pre></details></>}
     <p>{en?'The replay discards the first incomplete call and counts its simulated cost. It assumes the prefix would not change under the limit; it is not a new generation. Equal available budgets do not imply equal spending. MBPP tests are public.':'El replay descarta la primera llamada incompleta y cuenta su coste simulado. Supone que el prefijo no cambiaría con el límite; no es una generación nueva. Igual presupuesto disponible no implica igual gasto efectivo. Los tests MBPP son públicos.'}</p></>}
  </div>
 </Widget>;
}
