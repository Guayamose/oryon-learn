import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, LineChart, pct } from '@/widgets/kit';

const P=[.95,.6,.3,.1,.02];
const INITIAL=[1,2,3,4,2];
const success=(p:number,n:number)=>1-(1-p)**n;
/** Asignación exacta por ganancias marginales para cinco curvas Bernoulli. */
export default function DifficultyAllocator({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const en = locale === 'en';
  const [manual,setManual]=useState<number[]>(INITIAL),[budget,setBudget]=useState(12);
  const optimum=useMemo(()=>{
    const n=P.map(()=>0);
    for(let k=0;k<budget;k++){
      let best=0;
      for(let i=1;i<P.length;i++) if(P[i]*(1-P[i])**n[i]>P[best]*(1-P[best])**n[best]) best=i;
      n[best]++;
    }
    return n;
  },[budget]);
  // El resto se reparte por índice para conservar exactamente el presupuesto.
  const uniform=P.map((_,i)=>Math.floor(budget/P.length)+(i<budget%P.length?1:0));
  const used=manual.reduce((a,b)=>a+b,0);
  const quality=(x:number[])=>x.reduce((v,n,i)=>v+success(P[i],n),0)/P.length;
  return <Widget locale={locale} layout="bottom" hint={en ? "Allocate samples manually and compare with the greedy allocation. At the same budget, marginal gains must be ordered." : "Reparte las muestras a mano y compara con la asignación voraz. Con el mismo presupuesto, las ganancias marginales deben estar ordenadas."} onReset={()=>{setManual(INITIAL);setBudget(12);}}
    controls={<><Slider label={en ? "Total budget" : "Presupuesto total"} value={budget} min={1} max={30} step={1} onChange={setBudget}/>{manual.map((n,i)=><Slider key={i} label={`${en ? "Problem" : "Problema"} ${i+1}, p=${P[i]}`} value={n} min={0} max={15} step={1} onChange={v=>setManual(old=>old.map((x,j)=>j===i?v:x))}/>)}</>}
    readouts={<><Readout label={en ? "Manual samples / budget" : "Muestras manuales / presupuesto"} value={`${used} / ${budget}`}/><Readout label={en ? "Mean manual coverage" : "Cobertura media manual"} value={pct(quality(manual))}/><Readout label={en ? "Mean greedy coverage" : "Cobertura media voraz"} value={pct(quality(optimum))}/><Readout label={en ? "Mean uniform coverage" : "Cobertura media uniforme"} value={pct(quality(uniform))}/></>}>
    <LineChart series={[{name:'Manual',points:manual.map((v,i)=>[i+1,v]),color:'var(--viz-1)'},{name:(en ? 'Greedy' : 'Voraz'),points:optimum.map((v,i)=>[i+1,v]),color:'var(--viz-2)'},{name:(en ? 'Uniform' : 'Uniforme'),points:uniform.map((v,i)=>[i+1,v]),color:'var(--viz-3)'}]} x={{label:(en ? 'Problem (decreasing p)' : 'Problema (p decreciente)'),domain:[1,5],ticks:5}} y={{label:(en ? 'Number of samples' : 'Número de muestras'),domain:[0,16]}} height={250}/>
    {used!==budget && <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? <>For an equal-budget comparison, adjust the manual allocation to total {budget}.</> : <>Para comparar a igualdad de presupuesto, ajusta la asignación manual hasta sumar {budget}.</>}</p>}
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>{en ? "Hypothetical model with known independent probabilities; real use requires estimating them and paying the pilot cost. Uniform allocation assigns the remainder in problem order." : "Modelo hipotético con probabilidades conocidas e independientes; el caso real requiere estimarlas y pagar el sondeo. El reparto uniforme distribuye el resto por orden de problema."}</p>
  </Widget>;
}
