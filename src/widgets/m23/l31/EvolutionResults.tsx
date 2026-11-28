import {useEffect, useState} from 'react';
import {Widget, Select, Slider, Readout, Plot, FunctionGraph, Legend, num, useNarrow} from '@/widgets/kit';

type Step={step:number;island:number;parents:string[];prompt:string;proposal:string|null;train_bins:number|null;error:string|null;reset:number[]};
type Run={config:{islands:number;selection:string;temperature:number;steps:number;model:{sha256:Record<string,string>}};curve:number[];steps:Step[];final:{best:string;train_bins:number;validation_bins:number|null;best_fit_validation_bins:number|null}};
type Data={runs:Run[]};
const hashes:Record<string,string>={
 'qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf':'dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
 'qwen2.5-7b-instruct-q4_k_m-00002-of-00002.gguf':'539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a'};
const keys=['2-weighted-0.2','2-weighted-1','4-weighted-0.2','4-weighted-1','4-best-0.5'];
function valid(x:unknown):x is Data{
 if(!x || typeof x!=='object')return false;
 const d=x as Data;
 if(!Array.isArray(d.runs) || d.runs.length!==5)return false;
 const found=new Set<string>();
 for(const r of d.runs){
  const c=r.config, key=`${c?.islands}-${c?.selection}-${c?.temperature}`;
  if(!keys.includes(key) || found.has(key) || c.steps!==40 ||
   !Object.entries(hashes).every(([k,v])=>c.model?.sha256?.[k]===v) ||
   !Array.isArray(r.curve) || r.curve.length!==40 || !r.curve.every(Number.isFinite) ||
   !Array.isArray(r.steps) || r.steps.length!==40 || !r.steps.every((s,i)=>s.step===i && Number.isInteger(s.island) &&
    Array.isArray(s.parents) && s.parents.every(p=>typeof p==='string') && typeof s.prompt==='string' &&
    Array.isArray(s.reset) && s.reset.every(Number.isInteger)) ||
   !Number.isFinite(r.final?.train_bins) || r.curve[39]!==r.final.train_bins ||
   typeof r.final.best!=='string')return false;
  found.add(key);
 }
 return true;
}

/** Solo muestra cinco búsquedas reales completas; no rellena datos ausentes. */
export default function EvolutionResults({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
 const narrow=useNarrow();
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(false);
 const [islands,setIslands]=useState('4'),[selection,setSelection]=useState('weighted-1'),[step,setStep]=useState(40);
 useEffect(()=>{
  let active=true;
  fetch('/data/m23/l31/evolution-analysis.json').then(r=>{if(!r.ok)throw new Error('missing');return r.json();})
   .then(value=>{if(!valid(value))throw new Error('invalid');if(active)setData(value);})
   .catch(()=>{if(active)setError(true);});
  return ()=>{active=false};
 },[]);
 const chooseIslands=(value:string)=>{setIslands(value);if(value==='2' && selection==='best-0.5')setSelection('weighted-1');};
 const selected=data?.runs.find(r=>`${r.config.islands}-${r.config.selection}-${r.config.temperature}`===`${islands}-${selection}`);
 const all=data?.runs.flatMap(r=>r.curve)??[];
 const low=all.length?Math.floor(Math.min(...all)-1):0, high=all.length?Math.ceil(Math.max(...all)+1):1;
 const current=selected?.steps[step-1];
 const distinct=selected?new Set(selected.steps.slice(0,step).filter(s=>s.train_bins!==null && s.proposal!==null).map(s=>s.proposal)).size:0;
 return <Widget locale={locale} layout="bottom" hint={en ? "Compare the best training score observed during each search. Fewer bins are better." : "Compara la mejor puntuación de entrenamiento observada durante cada búsqueda. Menos contenedores es mejor."}
  onReset={()=>{setIslands('4');setSelection('weighted-1');setStep(40);}}
  controls={<><Select label={en ? "Islands" : "Islas"} value={islands} onChange={chooseIslands} options={[{value:'2',label:'2'},{value:'4',label:'4'}]}/>
   <Select label={en ? "Selection" : "Selección"} value={selection} onChange={setSelection} options={[
    {value:'weighted-0.2',label:(en ? 'Weighted, temperature 0.2' : 'Ponderada, temperatura 0,2')},
    {value:'weighted-1',label:(en ? 'Weighted, temperature 1' : 'Ponderada, temperatura 1')},
    ...(islands==='4'?[{value:'best-0.5',label:(en ? 'Top two' : 'Dos mejores')}]:[])]}/>
   <Slider label={en ? "Proposals" : "Propuestas"} min={1} max={40} step={1} value={step} onChange={setStep}/></>}
  readouts={selected?<><Readout label={en ? "Best training score so far" : "Mejor entrenamiento hasta ahora"} value={num(selected.curve[step-1],2)}/>
   <Readout label={en ? "Distinct valid expressions proposed" : "Expresiones válidas distintas propuestas"} value={String(distinct)}/>
   <Readout label={en ? "Final program validation" : "Validación del programa final"} value={selected.final.validation_bins===null?(en ? 'not available' : 'no disponible'):num(selected.final.validation_bins,2)}/></>:undefined}>
  <div style={{padding:'1rem',color:'var(--ink)'}}>
   {!selected?<p>{error?(en ? 'The full search is not yet available.' : 'La búsqueda completa todavía no está disponible.'):(en ? 'Loading results…' : 'Cargando resultados…')}</p>:
    <><Legend items={[{label:(en ? 'Best observed score' : 'Mejor puntuación observada'),color:'var(--viz-1)',kind:'line'}]}/>
     <div style={{marginBottom:'1.5rem'}}><Plot x={[1,40]} y={[low,high]} equal={false} height={220} grid="major" xStep={narrow?10:5} ariaLabel={en ? "Best mean training bins by proposals" : "Mejor número medio de contenedores en entrenamiento según propuestas"}>
      <FunctionGraph f={x=>selected.curve[Math.max(0,Math.min(39,Math.floor(x)-1))]} color="var(--viz-1)" width={2}/>
     </Plot></div>
     <p>{en ? "Proposal" : "Propuesta"} {step}: {current?.proposal??(en ? "no valid expression" : "sin expresión válida")}; {current?.train_bins==null ? (en ? "no score" : "sin puntuación") : `${num(current.train_bins,2)} ${en ? "training bins" : "contenedores en entrenamiento"}`}.</p>
     <p>{en ? "Island" : "Isla"} {current ? current.island+1 : "—"}; {en ? "parents" : "padres"}: {current?.parents.join(en ? " and " : " y ")}. {current?.reset.length ? `${en ? "Islands reset" : "Reinicio de islas"}: ${current.reset.map(i=>i+1).join(", ")}.` : (en ? "No reset at this step." : "Sin reinicio en este paso.")} {current?.error ? `${en ? "Evaluator reported" : "El evaluador informó"}: ${current.error}.` : ""}</p>
     <details><summary>{en ? "Show submitted prompt" : "Ver el prompt enviado"}</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{current?.prompt}</pre></details>
     <p>{en ? "The final program is evaluated once on validation" : "El programa final se evalúa una sola vez en validación"}: {selected.final.best}. {en ? "The best-fit baseline obtains" : "El baseline best-fit obtiene"} {selected.final.best_fit_validation_bins===null ? (en ? "result unavailable" : "resultado no disponible") : num(selected.final.best_fit_validation_bins,2)} {en ? "bins. Shown validation is for the complete final run, not the selected curve point." : "contenedores. La validación mostrada corresponde al final completo, no al punto seleccionado en la curva."}</p>
     <p>{en ? "Five searches with the same seeds and synthetic problems do not measure seed variation or ensure the chosen strategy generalizes." : "Cinco búsquedas, mismas semillas y problemas sintéticos; no miden variación entre semillas ni aseguran que la estrategia elegida generalice."}</p></>}
  </div>
 </Widget>;
}
