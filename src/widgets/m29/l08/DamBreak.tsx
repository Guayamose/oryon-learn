import { useMemo, useState } from 'react';
import { Widget, LineChart, Slider, Segmented, Readout, num } from '@/widgets/kit';
import { dam } from './lib';

/** Rotura de presa 1D con paredes reflectantes y flujo Rusanov o HLL. */
export default function DamBreak(){
  const [left,setLeft]=useState(2),[right,setRight]=useState(1),[method,setMethod]=useState('rusanov'),[time,setTime]=useState(.1);
  const result=useMemo(()=>dam(left,right,method,time),[left,right,method,time]);
  return <Widget layout="bottom" hint="Cambia alturas y flujo. Las paredes reflectantes no permiten pérdida de masa." onReset={()=>{setLeft(2);setRight(1);setMethod('rusanov');setTime(.1);}}
    controls={<><Slider label="Altura izquierda" value={left} min={.5} max={2} step={.1} onChange={setLeft}/><Slider label="Altura derecha" value={right} min={.5} max={2} step={.1} onChange={setRight}/><Slider label="Tiempo" value={time} min={0} max={.15} step={.01} onChange={setTime}/><Segmented label="Flujo numérico" value={method} onChange={setMethod} options={[{value:'rusanov',label:'Rusanov'},{value:'hll',label:'HLL'}]}/></>}
    readouts={<><Readout label="Masa inicial" value={num((left+right)/2,6)}/><Readout label="Masa final" value={num(result.mass,6)}/><Readout label="Pasos" value={String(result.steps)}/></>}>
    <LineChart series={[{name:'Altura',points:result.u.map((u,i)=>[(i+.5)/100,u[0]] as [number,number]),color:'var(--viz-1)'},{name:'Altura inicial',points:result.u.map((_,i)=>[(i+.5)/100,i<50?left:right] as [number,number]),color:'var(--ink-2)',dashed:true}]} x={{label:'posición'}} y={{label:'altura',domain:[0,2.5]}} height={270}/>
    <p>Modelo de aguas someras, gravedad 1; volúmenes finitos de primer orden y paredes reflectantes.</p>
  </Widget>;
}
