import reasonData from './PALResults.reasons.en.json';
const englishReasons: Record<string, string> = reasonData;
import {useEffect, useState} from 'react';
import {Widget, Segmented, Select, Readout, pct, num} from '@/widgets/kit';

type Family='gsm8k'|'gsm8k-large';
type Method='cot'|'pal';
type Example={id:string;family:Family;method:Method;category:string;reason:string;annotator:string;
 question:string;expected:string;parsed:string|null;model_output:string;observation:unknown;error:string|null};
type Data={metadata:{gsm8k_revision:string;model_sha256:Record<string,string>};analysis:{n_source_problems:number;results:Record<Family,{conditions:Record<Method,{accuracy:number;filter_rejections:number}>;
 difference_pal_minus_cot:number;paired_bootstrap_95:[number,number]}>};examples:Example[]};
const categories=[['all',"All"],['calculo',"Calculation"],['planteamiento',"Formulation"],
 ['formato',"Format"],['ejecucion',"Execution"],['rechazo_filtro',"Filter rejection"],['ambiguo',"Ambiguous"]];

function valid(x:unknown):x is Data{
 if(!x || typeof x!=='object')return false;
 const data=x as Data;
 if(data.metadata?.gsm8k_revision!=='740312add88f781978c0658806c59bc2815b9866' ||
  data.metadata?.model_sha256?.['qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf']!=='dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db' ||
  data.metadata?.model_sha256?.['qwen2.5-7b-instruct-q4_k_m-00002-of-00002.gguf']!=='539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a' ||
  data.analysis?.n_source_problems!==500 || !Array.isArray(data.examples) || data.examples.length!==80)return false;
 if(!data.examples.every(e=>typeof e.id==='string' && ['gsm8k','gsm8k-large'].includes(e.family) &&
  ['cot','pal'].includes(e.method) && categories.slice(1).some(c=>c[0]===e.category) &&
  e.annotator==='assistant' && typeof e.reason==='string' && typeof e.question==='string' &&
  typeof e.expected==='string' && typeof e.model_output==='string' && (e.parsed===null || typeof e.parsed==='string')))return false;
 return (['gsm8k','gsm8k-large'] as const).every(f=>{
  const r=data.analysis.results?.[f];
  return r && (['cot','pal'] as const).every(m=>Number.isFinite(r.conditions?.[m]?.accuracy) &&
   r.conditions[m].accuracy>=0 && r.conditions[m].accuracy<=1 && Number.isInteger(r.conditions[m].filter_rejections) &&
   r.conditions[m].filter_rejections>=0 && r.conditions[m].filter_rejections<=500) && Number.isFinite(r.difference_pal_minus_cot) &&
   Array.isArray(r.paired_bootstrap_95) && r.paired_bootstrap_95.length===2 && r.paired_bootstrap_95.every(Number.isFinite);
 });
}

/** Solo acepta la campaña completa y las 80 revisiones identificadas. */
export default function PALResults(){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
 const [family,setFamily]=useState<Family>('gsm8k'),[method,setMethod]=useState<Method>('cot');
 const [category,setCategory]=useState('all'),[selected,setSelected]=useState('');
 useEffect(()=>{
  let active=true;
  fetch('/data/m23/l14/pal-figure-data.json').then(r=>{if(!r.ok)throw new Error('missing');return r.json();})
   .then(value=>{if(!valid(value))throw new Error('invalid');if(active)setData(value);})
   .catch(()=>{if(active)setError(true);});
  return ()=>{active=false};
 },[]);
 const examples=data?.examples.filter(e=>e.family===family && e.method===method && (category==='all'||e.category===category)) || [];
 const chosen=examples.find(e=>e.id===selected) || examples[0];
 const stats=data?.analysis.results[family];
 return <Widget locale="en" layout="bottom" hint="Compare the same questions and a fixed set of assistant-reviewed errors. The variant adds a large multiplication to the original result."
  onReset={()=>{setFamily('gsm8k');setMethod('cot');setCategory('all');setSelected('');}}
  controls={<><Segmented label="Problems" value={family} onChange={v=>{setFamily(v as Family);setSelected('');}} options={[
   {value:'gsm8k',label:"Original"},{value:'gsm8k-large',label:"With large multiplication"}]}/>
   <Select label="Example method" value={method} onChange={v=>{setMethod(v as Method);setSelected('');}} options={[
    {value:'cot',label:"Chain of thought"},{value:'pal',label:'PAL'}]}/>
   <Select label="Category" value={category} onChange={v=>{setCategory(v);setSelected('');}} options={categories.map(([value,label])=>({value,label}))}/>
   {examples.length>0 && <Select label="Reviewed example" value={chosen.id} onChange={setSelected} options={examples.map(e=>({value:e.id,label:e.id}))}/>}</>}
  readouts={stats?<><Readout label="CoT" value={pct(stats.conditions.cot.accuracy)}/><Readout label="PAL" value={pct(stats.conditions.pal.accuracy)}/>
   <Readout label="PAL: filter rejections" value={String(stats.conditions.pal.filter_rejections)}/>
   <Readout label="PAL − CoT; paired interval" value={`${num(100*stats.difference_pal_minus_cot,1)} pp (${num(100*stats.paired_bootstrap_95[0],1)} to ${num(100*stats.paired_bootstrap_95[1],1)})`}/></>:undefined}>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   {!data?<p>{error?"The campaign and complete reviews are not yet available.":"Loading analysis…"}</p>:
    <><p>500 original problems and 500 paired variants. The error classification was done by the assistant, not by an independent person.</p>
     {chosen?<><strong>{categories.find(([key]) => key === chosen.category)?.[1] ?? chosen.category}: {englishReasons[chosen.reason] ?? chosen.reason}</strong><p>{chosen.question}</p>
      <p>Reference: {chosen.expected} · Parsed answer: {chosen.parsed ?? 'unrecognized'}</p>
      <details><summary>View model output</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{chosen.model_output}</pre></details>
      {chosen.observation!=null&&<details><summary>View execution or rejection observation</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(chosen.observation,null,2)}</pre></details>}
      {chosen.error&&<p>Logged result: {chosen.error}</p>}</>:
      <p>There is no reviewed example of this category in this combination.</p>}</>}
  </div>
 </Widget>;
}
