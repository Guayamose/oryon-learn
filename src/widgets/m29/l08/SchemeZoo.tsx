import { useMemo, useState } from 'react';
import { Widget, LineChart, Select, Slider, Readout, num } from '@/widgets/kit';
import { linearAdvection } from './lib';

/** Compara transporte periódico de una onda cuadrada con cuatro métodos. */
export default function SchemeZoo({locale='es'}:{locale?:'es'|'en'}){
  const en=locale==='en';
  const [method,setMethod]=useState('upwind'),[limiter,setLimiter]=useState('mc'),[steps,setSteps]=useState(120);
  const result=useMemo(()=>linearAdvection(method,limiter,.7,steps),[method,limiter,steps]);
  const series=[{name:en?'Numerical':'Numérico',points:result.u.map((y,i)=>[(i+.5)/100,y] as [number,number]),color:'var(--viz-1)'},{name:en?'Exact averages':'Medias exactas',points:result.exact.map((y,i)=>[(i+.5)/100,y] as [number,number]),color:'var(--ink-2)',dashed:true}];
  return <Widget layout="bottom" hint={en?'Change scheme and limiter. The reference is the exact average of the translated wave in each cell.':'Cambia de esquema y limitador. La referencia es la media exacta de la onda trasladada en cada celda.'} onReset={()=>{setMethod('upwind');setLimiter('mc');setSteps(120);}}
    controls={<><Select label={en?'Method':'Método'} value={method} onChange={setMethod} options={[{value:'upwind',label:'Upwind'},{value:'lax-wendroff',label:'Lax-Wendroff'},{value:'beam-warming',label:'Beam-Warming'},{value:'muscl',label:'MUSCL SSP-RK3'}]}/><Select label={en?'MUSCL limiter':'Limitador MUSCL'} value={limiter} onChange={setLimiter} options={[{value:'minmod',label:'Minmod'},{value:'mc',label:'MC'},{value:'superbee',label:'Superbee'}]}/><Slider label={en?'Steps':'Pasos'} value={steps} min={0} max={300} step={10} onChange={setSteps}/></>}
    readouts={<><Readout label={en?'Minimum':'Mínimo'} value={num(Math.min(...result.u),3)}/><Readout label={en?'Maximum':'Máximo'} value={num(Math.max(...result.u),3)}/><Readout label={en?'Revolutions':'Vueltas'} value={num(.7*steps/100,2)}/></>}>
    <LineChart series={series} x={{label:en?'position':'posición'}} y={{label:en?'cell average':'media de celda',domain:[-.5,1.5]}} height={270}/>
  </Widget>;
}
