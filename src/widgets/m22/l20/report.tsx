import {useState} from 'react';
import {num,useNarrow} from '@/widgets/kit';
import quickReport from './quick-report.json';
import quickMatched from './quick-matched.json';
import quickHighLR from './quick-high-lr.json';

export type Epoch = {epoch:number; minibatches:number; kl_k3:number; clip_fraction:number; entropy:number; stopped_early:boolean};
export type Evaluation = {seed:number; return:number; length:number; terminated:boolean; truncated:boolean};
export type History = {update:number; transitions:number; epochs:Epoch[]; evaluation:Evaluation[]; explained_variance:number|null};
export type Run = {id:string; label:string; seed:number; environment:string; config:{minibatch_size:number;learning_rate:number;clip_epsilon:number;target_kl:number|null}; history:History[]; provenance?:{source:string;quick:boolean;evaluation_policy:string;file:string}};
export type Report = {schema:'oryon-ppo-m22-l20-v1';source:string;quick:boolean;evaluation_policy:string;runs:Run[]};
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1e12;
const integer=(x:unknown):x is number=>Number.isSafeInteger(x)&&typeof x==='number'&&x>=0&&x<=1e12;
const short=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=300;
export function validReport(x:unknown):x is Report {try {const r=x as Report;if(!r||r.schema!=='oryon-ppo-m22-l20-v1'||!short(r.source)||!short(r.evaluation_policy)||typeof r.quick!=='boolean'||!Array.isArray(r.runs)||!r.runs.length||r.runs.length>100)return false;const ids=new Set<string>();let total=0;for(const run of r.runs){if(!short(run.id)||ids.has(run.id)||!short(run.label)||!short(run.environment)||!integer(run.seed)||!run.config||!integer(run.config.minibatch_size)||run.config.minibatch_size===0||!finite(run.config.learning_rate)||run.config.learning_rate<=0||!finite(run.config.clip_epsilon)||run.config.clip_epsilon<0||run.config.clip_epsilon>1||!(run.config.target_kl===null||(finite(run.config.target_kl)&&run.config.target_kl>0))||!Array.isArray(run.history)||!run.history.length||run.history.length>5000)return false;ids.add(run.id);let prev=-1,steps=-1;for(const h of run.history){if(!integer(h.update)||h.update<=prev||!integer(h.transitions)||h.transitions<steps||!Array.isArray(h.epochs)||h.epochs.length>1000||!Array.isArray(h.evaluation)||h.evaluation.length>1000||!(h.explained_variance===null||finite(h.explained_variance)))return false;prev=h.update;steps=h.transitions;total+=h.epochs.length+h.evaluation.length;if(total>100000)return false;let epoch=-1;for(const e of h.epochs){if(!integer(e.epoch)||e.epoch<=epoch||!integer(e.minibatches)||e.minibatches===0||!finite(e.kl_k3)||!finite(e.clip_fraction)||e.clip_fraction<0||e.clip_fraction>1||!finite(e.entropy)||typeof e.stopped_early!=='boolean')return false;epoch=e.epoch;}for(const e of h.evaluation)if(!integer(e.seed)||!finite(e.return)||!integer(e.length)||typeof e.terminated!=='boolean'||typeof e.truncated!=='boolean')return false;}}return true;}catch{return false;}}
const examples=[
  {data:quickReport as unknown as Report,file:'reducida, dos épocas y parada KL'},
  {data:quickMatched as unknown as Report,file:'reducida, tasa base sin parada KL'},
  {data:quickHighLR as unknown as Report,file:'reducida, tasa alta sin parada KL'},
];
export function displayReportText(value:string|undefined,locale:'es'|'en'){if(!value||locale==='es')return value;const fixed:Record<string,string>={'reducida, dos épocas y parada KL':'short run, two epochs and KL stopping','reducida, tasa base sin parada KL':'short run, base rate without KL stopping','reducida, tasa alta sin parada KL':'short run, high rate without KL stopping','voraz con entornos y semillas de evaluación separados':'greedy with separate evaluation environments and seeds'};return fixed[value]??value.replace(/^Sonda (\d+)$/,'Probe $1');}
const initialReport:Report={...examples[0].data,runs:examples.flatMap(({data,file})=>data.runs.map(run=>({...run,provenance:{source:data.source,quick:data.quick,evaluation_policy:data.evaluation_policy,file}})))};
export function useReport(locale:'es'|'en'='es'){const [report,setReport]=useState<Report|null>(()=>validReport(initialReport)?initialReport:null),[error,setError]=useState('');async function onFile(files:File[]){if(files.length>12||files.some(f=>f.size>4*1024*1024)||files.reduce((n,f)=>n+f.size,0)>12*1024*1024){setError(locale==='en'?'Maximum 12 files, 4 MiB each and 12 MiB total.':'Máximo 12 archivos, 4 MiB por archivo y 12 MiB en total.');return;}try{const parsed=await Promise.all(files.map(async file=>{const data:unknown=JSON.parse(await file.text());if(!validReport(data))throw new Error(file.name);return {data,file:file.name};}));const first=parsed[0].data,runs=parsed.flatMap(({data,file})=>data.runs.map(run=>({...run,provenance:{source:data.source,quick:data.quick,evaluation_policy:data.evaluation_policy,file}})));setReport({...first,runs});setError('');}catch{setError(locale==='en'?'At least one JSON file is invalid or incompatible with the lab schema. Previous data were not replaced.':'Al menos un JSON es inválido o incompatible con el esquema del laboratorio. No se sustituyeron los datos anteriores.');}}return {report,error,onFile};}
export function Upload({onFile,locale='es'}:{onFile:(files:File[])=>void;locale?:'es'|'en'}){return <label style={{display:'flex',flexDirection:'column',minWidth:0,maxWidth:'100%'}}>{locale==='en'?'PPO reports':'Informes PPO'} <input style={{minWidth:0,maxWidth:'100%'}} type="file" multiple accept=".json,application/json" onChange={e=>{const files=Array.from(e.target.files??[]);if(files.length)onFile(files);e.currentTarget.value='';}}/></label>;}
export function Empty({error,locale='es'}:{error:string;locale?:'es'|'en'}){return <div role="status" style={{padding:'1rem',border:'1px solid var(--line)',borderRadius:8}}><strong>{locale==='en'?'Waiting for lab measurements':'Esperando mediciones del laboratorio'}</strong><p>{locale==='en'?'Select one or more JSON files produced by the PPO cell. Files are processed in your browser and must follow the oryon-ppo-m22-l20-v1 schema. Curves appear when real results are loaded.':'Selecciona uno o varios JSON generados por la celda PPO. Los archivos se procesan en tu navegador y deben cumplir el esquema oryon-ppo-m22-l20-v1. No hay curvas hasta cargar resultados reales.'}</p>{error&&<p role="alert">{error}</p>}</div>;}
export function formatMetric(value:number){return value!==0&&Math.abs(value)<.0001?value.toExponential(2):num(value,4);}
export function Chart({points,label,xLabel,locale='es'}:{points:{x:number;y:number|null}[];label:string;xLabel:string;locale?:'es'|'en'}) {
  const narrow=useNarrow();
  const available=points.filter((p):p is {x:number;y:number}=>p.y!==null);
  if(!available.length)return <p role="status">{locale==='en'?'No measurements are available for this metric.':'No hay mediciones disponibles para esta magnitud.'}</p>;
  const minX=Math.min(...available.map(p=>p.x)),maxX=Math.max(...available.map(p=>p.x));
  const lo=Math.min(...available.map(p=>p.y)),hi=Math.max(...available.map(p=>p.y));
  const span=hi-lo||Math.max(1,Math.abs(lo)*.1),bottom=lo===hi?lo-span/2:lo;
  const maxAbs=Math.max(Math.abs(bottom),Math.abs(bottom+span));
  const scientific=maxAbs>0&&(maxAbs<.01||maxAbs>=10000);
  const decimals=scientific?Math.min(10,Math.max(2,Math.ceil(Math.log10(maxAbs/span))+2)):Math.min(10,Math.max(3,Math.ceil(-Math.log10(span))+2));
  const format=(value:number)=>scientific?value.toExponential(decimals):num(value,decimals);
  const ticks=[0,.5,1].map(i=>({i,label:format(bottom+span*i)}));
  const left=Math.min(220,Math.max(75,Math.max(...ticks.map(t=>t.label.length))*(narrow?12:8)+12));
  const xx=(x:number)=>left+(maxX===minX?(535-left)/2:(535-left)*(x-minX)/(maxX-minX));
  const yy=(y:number)=>210-150*(y-bottom)/span;
  const paths:{x:number;y:number}[][]=[];let segment:{x:number;y:number}[]=[];
  for(const p of points){if(p.y===null){if(segment.length)paths.push(segment);segment=[];}else segment.push({x:p.x,y:p.y});}
  if(segment.length)paths.push(segment);
  return <svg viewBox="0 0 560 255" role="img" aria-label={label} style={{width:'100%',height:'auto'}}>
    {ticks.map(({i,label:tick})=><g key={i}><line x1={left} x2="535" y1={210-150*i} y2={210-150*i} stroke="var(--viz-grid)"/><text x={left-10} y={214-150*i} textAnchor="end" fontSize={narrow?20:13} fill="var(--ink-2)">{tick}</text></g>)}
    {paths.map((path,i)=><polyline key={i} points={path.map(p=>`${xx(p.x)},${yy(p.y)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>)}
    {available.map((p,i)=><circle key={i} cx={xx(p.x)} cy={yy(p.y)} r="3.5" fill="var(--viz-1)"/>)}
    <text x={left} y="240" fontSize={narrow?20:13} fill="var(--ink-2)">{minX}</text><text x="535" y="240" textAnchor="end" fontSize={narrow?20:13} fill="var(--ink-2)">{maxX} {xLabel}</text>
  </svg>;
}
