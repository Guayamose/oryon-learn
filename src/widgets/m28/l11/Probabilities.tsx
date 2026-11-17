import { useState } from 'react';
import { Widget, Plot, Curve, Region, Segment, Slider, Readout, Legend, num, type Vec2 } from '@/widgets/kit';
import { N } from './math';

export default function Probabilities(){
  const [K,setK]=useState(100);const S=100,r=.03,sigma=.25,T=1,a=sigma*Math.sqrt(T),d1=(Math.log(S/K)+(r+.5*sigma*sigma)*T)/a,d2=d1-a;
  const pdf=(s:number,m:number)=>Math.exp(-Math.pow(Math.log(s/S)-(m-.5*sigma*sigma)*T,2)/(2*sigma*sigma*T))/(s*sigma*Math.sqrt(2*Math.PI*T));
  const points=(m:number):Vec2[]=>Array.from({length:220},(_,i)=>{const s=30+i;return [s,pdf(s,m)];});
  return <Widget layout="bottom" hint="La región a la derecha del strike corresponde a ejercicio. N(d1) es probabilidad bajo el numerario acción solo aquí, con dividendo cero." onReset={()=>setK(100)} controls={<Slider label="Strike K" value={K} min={70} max={150} step={5} onChange={setK}/>} readouts={<><Readout label="Q: N(d₂)" value={num(N(d2),4)}/><Readout label="Medida acción: N(d₁)" value={num(N(d1),4)}/></>}>
    <Legend items={[{label:'Densidad Q',color:'var(--viz-1)',kind:'line'},{label:'Densidad medida acción',color:'var(--viz-2)',kind:'line'},{label:'Strike',color:'var(--ink-2)',kind:'line'}]}/>
    <Plot x={[-20,250]} y={[-.002,.024]} equal={false} height={260} xLabel="Precio final" yLabel="Densidad" ariaLabel="Probabilidad de ejercicio bajo dos numerarios"><Region f={s=>pdf(s,r)} a={K} b={250} color="var(--viz-1)" opacity={.18}/><Region f={s=>pdf(s,r+sigma*sigma)} a={K} b={250} color="var(--viz-2)" opacity={.18}/><Curve points={points(r)} color="var(--viz-1)" width={2}/><Curve points={points(r+sigma*sigma)} color="var(--viz-2)" width={2}/><Segment from={[K,0]} to={[K,.022]} color="var(--ink-2)" dashed/></Plot>
  </Widget>;
}
