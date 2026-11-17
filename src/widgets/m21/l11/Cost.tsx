import { useState } from 'react';
import { Widget, Slider, LineChart, Readout, num } from '@/widgets/kit';

/** Modelo alfa-beta ilustrativo para cuatro all-reduce por capa. */
export default function Cost() {
  const [slow,setSlow]=useState(10),[compute,setCompute]=useState(50);
  const ranks=[1,2,4,8,16];
  const comm=(t:number,bw:number)=>t===1?0:4*(2*(t-1)*0.001+2*(t-1)/t*0.1/bw*1000);
  const total=(t:number,bw:number)=>compute/t+comm(t,bw);
  const series=[{name:'Enlace rápido hipotético',color:'var(--viz-1)',points:ranks.map(t=>[t,total(t,100)] as [number,number])},
    {name:'Cambia de enlace tras 8 GPU',color:'var(--viz-2)',points:ranks.map(t=>[t,total(t,t<=8?100:slow)] as [number,number])}];
  return <Widget hint="Reduce el ancho de banda entre nodos y observa cuánto cuesta extender el grupo más allá de ocho GPU." onReset={()=>{setSlow(10);setCompute(50);}}
    controls={<><Slider label="Red entre nodos (GB/s)" value={slow} min={5} max={50} step={5} onChange={setSlow}/><Slider label="Cómputo sin repartir (ms)" value={compute} min={20} max={100} step={10} onChange={setCompute}/></>}
    readouts={<><Readout label="Tiempo a 16 GPU (ms)" value={num(total(16,slow),2)}/><Readout label="Fracción de comunicación a 16" value={num(100*comm(16,slow)/total(16,slow),1)+' %'}/></>}>
    <LineChart series={series} x={{label:'Grado de paralelismo',domain:[1,16]}} y={{label:'Tiempo por capa (ms)',domain:[0,180]}} height={260}/>
  </Widget>;
}
