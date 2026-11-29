import RepairResultsEnglish from './RepairResults.english';
import { useWidgetLocale } from '@/widgets/kit/locale';
import type { Locale } from '@/lib/i18n';
import {useEffect, useState} from 'react';
import {Widget, Segmented, Select, Readout, pct, num} from '@/widgets/kit';

type Mode='calls'|'budget_caps';
type Method='resample'|'binary'|'repair'|'reflexion';
type Point={success:number;difference_from_resample:number;paired_95:[number,number];mean_prefix_tokens:number};
type Group={calls:Point[];budget_caps:Point[];mean_input_tokens:number;mean_output_tokens:number;filter_rejected_candidates:number};
type Data={n_tasks:number;conditions:Record<Method,Group>;metadata:{model:string;model_revision:string;dataset_revision:string;expected_model_sha256:string[]}};
type ReplayPoint={success:number;mean_spent_input:number;mean_spent_output:number;mean_spent_total:number;no_candidate:number};
type Replay={n_tasks:number;source_sha256:string;budget_grid:number[];conditions:Record<string,Record<Method,ReplayPoint>>;
 comparisons:Record<string,Record<Method,{difference_vs_resample:number;paired_bootstrap_95:[number,number]}>>};
const methods:Method[]=['resample','binary','repair','reflexion'];
const budgets=[256,512,768,1024,1536,2048,3072,4096];
const labels:Record<Method,string>={resample:'Remuestreo',binary:'Resultado binario',repair:'Traza',reflexion:'Traza y reflexión'};
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];

function valid(x:unknown):x is Data{
 if(!x || typeof x!=='object')return false;
 const data=x as Data;
 if(data.n_tasks!==50 || !data.conditions || data.metadata?.model!=='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf' ||
  data.metadata.model_revision!=='bb5d59e06d9551d752d08b292a50eb208b07ab1f' ||
  data.metadata.dataset_revision!=='4bb6404fdc6cacfda99d4ac4205087b89d32030c' ||
  data.metadata.expected_model_sha256?.[0]!=='dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db' ||
  data.metadata.expected_model_sha256?.[1]!=='539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a')return false;
 return methods.every(m=>{
  const g=data.conditions[m];
  return g && Number.isFinite(g.mean_input_tokens) && g.mean_input_tokens>=0 && Number.isInteger(g.filter_rejected_candidates) && g.filter_rejected_candidates>=0 &&
   Number.isFinite(g.mean_output_tokens) && g.mean_output_tokens>=0 &&
   (['calls','budget_caps'] as const).every(mode=>Array.isArray(g[mode]) && g[mode].length===(mode==='calls'?5:4) &&
    g[mode].every(p=>Number.isFinite(p.success) && p.success>=0 && p.success<=1 && Number.isFinite(p.mean_prefix_tokens) && p.mean_prefix_tokens>=0 &&
     Number.isFinite(p.difference_from_resample) && Array.isArray(p.paired_95) && p.paired_95.length===2 && p.paired_95.every(Number.isFinite)));
 });
}

function validReplay(x:unknown):x is Replay{
 if(!x || typeof x!=='object')return false;
 const r=x as Replay;
 if(r.n_tasks!==50 || r.source_sha256!=='9d6432831dca3c7818a63d8666002e065e30c359c99e5b2a609572fdf248f363' ||
  !Array.isArray(r.budget_grid) || r.budget_grid.join(',')!==budgets.join(','))return false;
 return budgets.every(b=>methods.every(m=>{
  const p=r.conditions?.[String(b)]?.[m],c=r.comparisons?.[String(b)]?.[m];
  return p && Number.isFinite(p.success) && p.success>=0 && p.success<=1 &&
   [p.mean_spent_input,p.mean_spent_output,p.mean_spent_total].every(n=>Number.isFinite(n)&&n>=0) &&
   Math.abs(p.mean_spent_total-p.mean_spent_input-p.mean_spent_output)<1e-6 &&
   Number.isInteger(p.no_candidate) && p.no_candidate>=0 && p.no_candidate<=50 &&
   c && Number.isFinite(c.difference_vs_resample) && Array.isArray(c.paired_bootstrap_95) &&
   c.paired_bootstrap_95.length===2 && c.paired_bootstrap_95.every(Number.isFinite);
 }));
}

/** Curvas solo para el análisis completo; costes observados separados del techo. */
function RepairResultsSpanish(){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
 const [replay,setReplay]=useState<Replay|null>(null);
 const [mode,setMode]=useState<Mode>('calls'),[index,setIndex]=useState('0');
 const [method,setMethod]=useState<Method>('repair');
 useEffect(()=>{
  let active=true;
  Promise.all(['/data/m23/l14/mbpp-analysis.json','/data/m23/l14/mbpp-budget-replay.json'].map(url=>
   fetch(url).then(r=>{if(!r.ok)throw new Error('missing');return r.json();})))
   .then(([value,simulated])=>{if(!valid(value)||!validReplay(simulated))throw new Error('invalid');if(active){setData(value);setReplay(simulated);}})
   .catch(()=>{if(active)setError(true);});
  return ()=>{active=false};
 },[]);
 const choices=mode==='calls'?['1','2','3','4','5']:budgets.map(String);
 const i=Number(index),budget=String(budgets[i]);
 const point=(m:Method):Point|undefined=>{
  if(mode==='calls')return data?.conditions[m].calls[i];
  const p=replay?.conditions[budget]?.[m],c=replay?.comparisons[budget]?.[m];
  return p&&c?{success:p.success,difference_from_resample:c.difference_vs_resample,paired_95:c.paired_bootstrap_95,mean_prefix_tokens:p.mean_spent_total}:undefined;
 };
 const selected=point(method),baseline=point('resample');
  return <Widget layout="bottom" hint="Los techos de tokens usan una simulación de corte sobre llamadas medidas. Igual presupuesto disponible no implica igual gasto."
  onReset={()=>{setMode('calls');setIndex('0');setMethod('repair');}}
  controls={<><Segmented label="Eje del presupuesto" value={mode} onChange={v=>{setMode(v as Mode);setIndex('0');}} options={[
   {value:'calls',label:'Llamadas'},{value:'budget_caps',label:'Tokens totales'}]}/>
   <Select label="Techo" value={index} onChange={setIndex} options={choices.map((x,j)=>({value:String(j),label:x}))}/>
   <Select label="Diferencia frente a remuestreo" value={method} onChange={v=>setMethod(v as Method)} options={methods.map(m=>({value:m,label:labels[m]}))}/></>}
  readouts={selected?<><Readout label="Diferencia pareada" value={`${num(100*selected.difference_from_resample,1)} pp`}/>
   <Readout label={mode==='calls'?'Tokens del prefijo · método / remuestreo':'Gasto simulado · método / remuestreo'} value={`${num(selected.mean_prefix_tokens,0)} / ${num(baseline?.mean_prefix_tokens??0,0)}`}/>
   <Readout label="Bootstrap 95 %" value={`${num(100*selected.paired_95[0],1)} a ${num(100*selected.paired_95[1],1)} pp`}/></>:undefined}>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   {!data?<p>{error?'La campaña MBPP completa todavía no está disponible.':'Cargando análisis…'}</p>:
    <><p>50 tareas MBPP; la selección usa tests visibles y se evalúa después con los reservados.</p>
     {methods.map((m,j)=>{const value=point(m)?.success??0;return <div key={m} style={{marginBottom:'.7rem'}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:'.5rem'}}><span>{labels[m]}</span><span>{pct(value)}</span></div>
      <div style={{height:16,background:'var(--surface-3)',borderRadius:4}}><div style={{width:`${100*value}%`,height:'100%',background:colors[j],borderRadius:4}}/></div>
     </div>;})}
     {mode==='calls'?<p>Para {labels[method]}, el último prefijo completo cuesta de media {num(selected?.mean_prefix_tokens??0,0)} tokens por tarea; la trayectoria completa cuesta {num(data.conditions[method].mean_input_tokens+data.conditions[method].mean_output_tokens,0)}.</p>:
      <p>Para {labels[method]}, el replay gasta de media {num(replay?.conditions[budget]?.[method].mean_spent_input??0,0)} tokens de entrada y {num(replay?.conditions[budget]?.[method].mean_spent_output??0,0)} de salida por tarea, incluidas las llamadas interrumpidas; {replay?.conditions[budget]?.[method].no_candidate??0} tareas quedan sin candidato completo.</p>}
     <p>Candidatos rechazados por el filtro: {data.conditions[method].filter_rejected_candidates}. La reflexión usa llamadas adicionales y los tests MBPP son públicos.</p></>}
  </div>
 </Widget>;
}


export default function RepairResults({ locale }: { locale?: Locale } = {}) {
  const language = useWidgetLocale(locale);
  return language === 'en' ? <RepairResultsEnglish /> : <RepairResultsSpanish />;
}
