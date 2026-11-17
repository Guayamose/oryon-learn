import { useState } from 'react';
import { Widget, LineChart, Slider, Readout, pct, type Vec2 } from '@/widgets/kit';

/** Diversificación de riesgos idiosincráticos independientes bajo un factor común. */
export default function Diversification() {
  const [rho,setRho]=useState(.25),[n,setN]=useState(10);
  const sigma=.2;
  const total=(k:number)=>sigma*Math.sqrt(rho+(1-rho)/k);
  const floor=sigma*Math.sqrt(rho);
  const points=Array.from({length:100},(_,i)=>[i+1,total(i+1)] as Vec2);
  return <Widget hint="Añade activos equiponderados o cambia la correlación común. El riesgo específico se promedia; el factor común permanece." onReset={()=>{setRho(.25);setN(10);}}
    controls={<><Slider label="Número de activos N" value={n} min={1} max={100} step={1} onChange={setN}/><Slider label="Correlación común ρ" value={rho} min={0} max={1} step={.05} onChange={setRho}/></>}
    readouts={<><Readout label="Volatilidad de la cartera" value={pct(total(n))}/><Readout label="Límite sistemático" value={pct(floor)}/></>}>
    <LineChart series={[{name:'Cartera equiponderada',points,color:'var(--viz-1)'},{name:'Límite del factor',points:[[1,floor],[100,floor]],color:'var(--ink-2)',dashed:true}]} x={{label:'Número de activos',domain:[1,100]}} y={{label:'Volatilidad',domain:[0,.21]}} marker={n} endDots={false}/>
  </Widget>;
}
