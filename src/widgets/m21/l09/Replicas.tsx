import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Select, Readout, Legend, Callout, num } from '@/widgets/kit';

/** Un paso escalar ilustra qué garantiza y qué no garantiza promediar gradientes. */
export default function Replicas({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [mode,setMode] = useState('normal');
  const initial = mode === 'inicio' ? [1,1,1,2] : [1,1,1,1];
  const gradients = mode === 'dropout' ? [0.1,0.4,0.6,0.9] : [0.2,0.4,0.6,0.8];
  const mean = gradients.reduce((a,b)=>a+b,0)/4;
  const result = initial.map((x,i)=>mode === 'ausente' ? x : x-0.1*(mode === 'omitido' && i===3 ? gradients[i] : mean));
  const spread = Math.max(...result)-Math.min(...result);
  return <Widget hint={en ? "Introduce a failure and check the weights after the step. Different masks change the gradients, and the replicas receive the same average." : "Inyecta un fallo y observa los pesos después del paso. Las máscaras distintas cambian los gradientes, pero el promedio es común."} onReset={()=>setMode('normal')}
    controls={<Select label={en ? "Scenario" : "Escenario"} value={mode} onChange={setMode} options={[{value:'normal',label:(en ? "Correct" : "Correcto")},{value:'inicio',label:(en ? "Missing broadcast" : "Sin broadcast")},{value:'dropout',label:(en ? "Different dropout masks" : "Dropout distinto")},{value:'omitido',label:(en ? "Local step" : "Paso local")},{value:'ausente',label:(en ? "Missing gradient" : "Gradiente ausente")}]}/>}
    readouts={<>{mode === 'ausente' ? <Callout tone="warn">{en ? "The bucket is incomplete, so the update stalls. The protocol must handle parameters with missing gradients." : "El bucket no está listo: no hay actualización. El protocolo debe gestionar los parámetros sin gradiente."}</Callout> : <Readout label={en ? "Mean gradient" : "Gradiente medio"} value={num(mean,3)}/>}<Readout label={en ? "Maximum difference" : "Máxima diferencia"} value={num(spread,3)}/></>}>
    <div style={{padding:'1rem 1rem 0'}}><Legend items={[{label:(en ? "Initial weight" : "Peso inicial"),color:'var(--viz-1)',kind:'area'},{label:(en ? "Final weight" : "Peso final"),color:'var(--viz-2)',kind:'area'}]}/></div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'0.75rem',padding:'1rem'}}>
      {result.map((v,i)=><div key={i} style={{border:'1px solid var(--line)',padding:'0.7rem',borderRadius:'var(--r-sm)',minWidth:0}}><strong>{en ? "Rank " : "Rango "}{i}</strong><p>{en ? "Local gradient: " : "Gradiente local: "}{mode === 'ausente' && i === 3 ? (en ? 'missing' : 'ausente') : num(gradients[i],2)}</p><div aria-label={`${en ? 'Initial weight' : 'Peso inicial'} ${num(initial[i],2)}`} style={{height:'0.6rem',width:`${initial[i]/2*100}%`,background:'var(--viz-1)'}}/><div aria-label={`${en ? 'Final weight' : 'Peso final'} ${num(v,3)}`} style={{height:'0.6rem',width:`${v/2*100}%`,background:'var(--viz-2)',marginTop:'0.25rem'}}/><p>{en ? "Initial " : "Inicial "}{num(initial[i],2)}; {mode === 'ausente' ? (en ? "no step" : "sin paso") : (en ? "updated" : "actualizado")} {num(v,3)}</p></div>)}
    </div>
  </Widget>;
}
