import { useState } from 'react';
import { Widget, Slider, Readout, ScatterPlot, num, r2 } from '@/widgets/kit';
import { paretoData } from './paretoData';

/** Resultados medidos de FAISS en Cohere-500k; memoria de códigos y originales explícita. */
export default function Pareto({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [target,setTarget]=useState(0.3);
  const group=(name:string)=>name.startsWith('PQ')?0:(name.includes('rerank')||name==='Exacta'?2:1);
  const points=paretoData.map(p=>({...p,group:group(p.name)}));
  const feasible=points.filter(p=>p.recall>=target).sort((a,b)=>a.bytes-b.bytes||a.name.localeCompare(b.name));
  const best=feasible[0];
  const groups=['PQ','IVF-PQ',en ? 'Exact or reranked' : 'Exacta o reordenación'];
  return <Widget locale={locale} layout="bottom" hint={en ? "Choose minimum recall. The cheapest option is selected only among measured configurations under the described memory model." : "Elige el recall mínimo. La opción más barata se selecciona solo entre las configuraciones medidas y con el modelo de memoria descrito."} onReset={()=>setTarget(0.3)} controls={<Slider label={en ? "Minimum recall@10" : "Recall@10 mínimo"} value={target} min={0} max={1} step={0.05} onChange={setTarget}/>} readouts={<><Readout label={en ? "Cheapest configuration" : "Configuración más barata"} value={best ? (en && best.name === "Exacta" ? "Exact" : best.name) : (en ? "none" : "ninguna")}/><Readout label={en ? "Bytes per vector" : "Bytes por vector"} value={best?num(best.bytes,2):(en ? 'no option' : 'sin opción')}/><Readout label={en ? "Measured recall" : "Recall medido"} value={best?num(best.recall,3):(en ? 'no option' : 'sin opción')}/></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 20rem),1fr))',gap:'1rem',minWidth:0}}>
      <ScatterPlot points={points.map(p=>({x:r2(Math.log10(p.bytes)),y:p.recall,group:p.group,label:p.name}))} groups={groups} x={{label:(en ? 'log10(bytes per vector)' : 'log10(bytes por vector)'),domain:[0,4]}} y={{label:'Recall@10',domain:[0,1]}} height={270}/>
      <ScatterPlot points={points.map(p=>({x:r2(Math.log10(p.qps)),y:p.recall,group:p.group,label:p.name}))} groups={groups} x={{label:(en ? 'log10(queries/s)' : 'log10(consultas/s)'),domain:[-1,4]}} y={{label:'Recall@10',domain:[0,1]}} height={270}/>
    </div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "500,000 Cohere vectors, 16 queries, FAISS CPU with 20 threads. A single speed measurement under shared load is not conclusive. Reranking includes storing originals; not all auxiliary structures are included." : "500000 vectores Cohere, 16 consultas, FAISS CPU con 20 hilos. Una sola medición de velocidad con carga compartida no es una comparación concluyente. Reordenar incluye guardar los originales; no se incluyen todas las estructuras auxiliares."}</p>
  </Widget>;
}
