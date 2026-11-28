import {useEffect, useState} from 'react';
import {Widget, Select, Readout, pct, num} from '@/widgets/kit';

type Method='direct'|'repair'|'translated'|'deterministic';
type Rate={success:number;count:number;interval_95:[number,number]|null};
type Group={n_blocks:number;n_seeds:number;rates:Record<Method,Rate>;mean_plan_tokens:number;mean_translation_tokens:number};
type Data={metadata:{model:string;revision:string;planner:string;expected_model_sha256:string[]};groups:Group[]};
const methods:Method[]=['direct','repair','translated','deterministic'];
const labels:Record<Method,string>={direct:'Plan directo',repair:'Generar y validar',translated:'PDDL del modelo',deterministic:'PDDL determinista'};
const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)'];

function valid(x:unknown):x is Data{
 if(!x || typeof x!=='object')return false;
 const d=x as Data;
 if(d.metadata?.model!=='qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf' ||
  d.metadata.revision!=='bb5d59e06d9551d752d08b292a50eb208b07ab1f' ||
  d.metadata.expected_model_sha256?.[0]!=='dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db' ||
  d.metadata.expected_model_sha256?.[1]!=='539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a' ||
  d.metadata.planner!=='pyperplan 2.1 BFS' || !Array.isArray(d.groups) || d.groups.length!==5)return false;
 const sizes=new Set<number>();
 for(const g of d.groups){
  if(![2,3,4,5,6].includes(g.n_blocks) || g.n_seeds!==10 || sizes.has(g.n_blocks) ||
   !Number.isFinite(g.mean_plan_tokens) || g.mean_plan_tokens<0 ||
   !Number.isFinite(g.mean_translation_tokens) || g.mean_translation_tokens<0)return false;
  sizes.add(g.n_blocks);
  if(!methods.every(m=>{
   const r=g.rates?.[m];
   return r && Number.isFinite(r.success) && r.success>=0 && r.success<=1 && Number.isInteger(r.count) &&
    r.count>=0 && r.count<=10 && Math.abs(r.success-r.count/10)<1e-12 &&
    (m==='deterministic'?r.interval_95===null:Array.isArray(r.interval_95) && r.interval_95.length===2 &&
     r.interval_95.every(Number.isFinite) && r.interval_95[0]<=r.interval_95[1]);
  }))return false;
 }
 return true;
}

/** Repeticiones estocásticas sobre cinco plantillas; sin datos de relleno. */
export default function BlocksResults({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const labelOf=(method:Method)=>en ? ({direct:'Direct plan',repair:'Generate and validate',translated:'Model PDDL',deterministic:'Deterministic PDDL'} as Record<Method,string>)[method] : labels[method];
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
 const [size,setSize]=useState('2'),[method,setMethod]=useState<Method>('direct');
 useEffect(()=>{
  let active=true;
  fetch('/data/m23/l15/blocks-analysis.json').then(r=>{if(!r.ok)throw new Error('missing');return r.json();})
   .then(value=>{if(!valid(value))throw new Error('invalid');if(active)setData(value);})
   .catch(()=>{if(active)setError(true);});
  return ()=>{active=false};
 },[]);
 const group=data?.groups.find(g=>g.n_blocks===Number(size)),rate=group?.rates[method];
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare direct, repaired, and PDDL-translated plans on the same blocks template. Seeds repeat one task per size." : "Compara planes directos, reparados y traducidos a PDDL sobre la misma plantilla de bloques. Las semillas repiten una sola tarea por tamaño."}
  onReset={()=>{setSize('2');setMethod('direct');}}
  controls={<><Select label={en ? "Blocks" : "Bloques"} value={size} onChange={setSize} options={[2,3,4,5,6].map(n=>({value:String(n),label:String(n)}))}/>
   <Select label={en ? "Condition interval" : "Intervalo de la condición"} value={method} onChange={v=>setMethod(v as Method)} options={methods.map(m=>({value:m,label:labelOf(m)}))}/></>}
  readouts={rate?<><Readout label={en ? "Valid plans" : "Planes válidos"} value={`${rate.count} / 10`}/>
   <Readout label={en ? "95% Wilson interval over seeds" : "Wilson 95 % sobre semillas"} value={rate.interval_95?`${pct(rate.interval_95[0])} ${en ? "to" : "a"} ${pct(rate.interval_95[1])}`:(en ? 'not applicable' : 'no corresponde')}/></>:undefined}>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   {!group?<p>{error?(en ? 'The complete blocks campaign is not yet available.' : 'La campaña completa de bloques todavía no está disponible.'):(en ? 'Loading analysis…' : 'Cargando análisis…')}</p>:
    <><p>{en ? "Qwen2.5-7B-Instruct Q4_K_M and pyperplan BFS, with independent checking of preconditions and goal." : "Qwen2.5-7B-Instruct Q4_K_M y pyperplan BFS, con verificación independiente de precondiciones y meta."}</p>
     {methods.map((m,i)=><div key={m} style={{marginBottom:'.7rem'}}>
      <div style={{display:'flex',justifyContent:'space-between',gap:'.5rem'}}><span>{labelOf(m)}</span><span>{pct(group.rates[m].success)}</span></div>
      <div style={{height:16,background:'var(--surface-3)',borderRadius:4}}><div style={{width:`${100*group.rates[m].success}%`,height:'100%',background:colors[i],borderRadius:4}}/></div>
     </div>)}
     <p>{en ? <>Mean tokens: {num(group.mean_plan_tokens,0)} for proposal and repairs; {num(group.mean_translation_tokens,0)} for translation. The deterministic baseline does not use model translation and receives no interval for repeating the same problem.</> : <>Tokens medios: {num(group.mean_plan_tokens,0)} para propuesta y reparaciones; {num(group.mean_translation_tokens,0)} para traducción. La línea base determinista no usa la traducción del modelo y no recibe intervalo por repetir el mismo problema.</>}</p>
     <p>{en ? "Intervals describe ten seeds of one template and do not generalize to other problems; the restricted parser may reject equivalent PDDL." : "Los intervalos describen diez semillas de una plantilla, no generalizan a otros problemas; el parser restringido puede rechazar PDDL equivalente."}</p></>}
  </div>
 </Widget>;
}
