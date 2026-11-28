import { useMemo, useState } from 'react';
import { Widget, LineChart, Slider, Segmented, Readout, num } from '@/widgets/kit';
import { dam } from './lib';

/** Rotura de presa 1D con paredes reflectantes y flujo Rusanov o HLL. */
export default function DamBreak({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [left,setLeft]=useState(2),[right,setRight]=useState(1),[method,setMethod]=useState('rusanov'),[time,setTime]=useState(.1);
  const result=useMemo(()=>dam(left,right,method,time),[left,right,method,time]);
  return <Widget layout="bottom" hint={en?'Change heights and flux. Reflective walls prevent mass loss.':'Cambia alturas y flujo. Las paredes reflectantes no permiten pérdida de masa.'} onReset={()=>{setLeft(2);setRight(1);setMethod('rusanov');setTime(.1);}}
    controls={<><Slider label={en?'Left height':'Altura izquierda'} value={left} min={.5} max={2} step={.1} onChange={setLeft}/><Slider label={en?'Right height':'Altura derecha'} value={right} min={.5} max={2} step={.1} onChange={setRight}/><Slider label={en?'Time':'Tiempo'} value={time} min={0} max={.15} step={.01} onChange={setTime}/><Segmented label={en?'Numerical flux':'Flujo numérico'} value={method} onChange={setMethod} options={[{value:'rusanov',label:'Rusanov'},{value:'hll',label:'HLL'}]}/></>}
    readouts={<><Readout label={en?'Initial mass':'Masa inicial'} value={num((left+right)/2,6)}/><Readout label={en?'Final mass':'Masa final'} value={num(result.mass,6)}/><Readout label={en?'Steps':'Pasos'} value={String(result.steps)}/></>}>
    <LineChart series={[{name:en?'Height':'Altura',points:result.u.map((u,i)=>[(i+.5)/100,u[0]] as [number,number]),color:'var(--viz-1)'},{name:en?'Initial height':'Altura inicial',points:result.u.map((_,i)=>[(i+.5)/100,i<50?left:right] as [number,number]),color:'var(--ink-2)',dashed:true}]} x={{label:en?'position':'posición'}} y={{label:en?'height':'altura',domain:[0,2.5]}} height={270}/>
    <p>{en?'Shallow-water model, gravity 1; first-order finite volumes and reflective walls.':'Modelo de aguas someras, gravedad 1; volúmenes finitos de primer orden y paredes reflectantes.'}</p>
  </Widget>;
}
