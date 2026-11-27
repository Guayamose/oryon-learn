import { useState } from 'react';
import { Widget, Slider, Segmented, BarChart, Readout, num } from '@/widgets/kit';

/** Compara reglas sobre puntuaciones hipotéticas editables, no datos empíricos. */
export default function AggregationShowdown() {
  const [x,setX] = useState(0.55);
  const [rule,setRule] = useState<'min'|'prod'|'last'|'mean'>('min');
  const rows = [[0.9,x,0.9],[0.72,0.72],[0.84,0.84,0.84,0.84]];
  const score = (a:number[]) => rule === 'min' ? Math.min(...a) : rule === 'prod' ? a.reduce((v,z)=>v*z,1) : rule === 'last' ? a[a.length-1] : a.reduce((v,z)=>v+z,0)/a.length;
  const values = rows.map(score); const best = values.indexOf(Math.max(...values));
  return <Widget hint="Cambia el paso central de A y la regla. Compara C, más larga, con B." onReset={() => {setX(0.55);setRule('min');}}
    controls={<><Segmented label="Agregación" value={rule} onChange={setRule} options={[{value:'min',label:'Mínimo'},{value:'prod',label:'Producto'},{value:'last',label:'Último'},{value:'mean',label:'Media'}]}/><Slider label="Paso central de A" value={x} min={0} max={1} step={0.01} onChange={setX}/></>}
    readouts={<><Readout label="Seleccionada" value={['A','B','C'][best]}/><Readout label="Puntuación seleccionada" value={num(values[best],3)}/></>}>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>A: 0.90, {num(x,2)}, 0.90. B: 0.72, 0.72. C: cuatro pasos de 0.84.</p>
    <BarChart data={values.map((value,i)=>({label:['A','B','C'][i],value}))} highlight={['A','B','C'][best]}/>
  </Widget>;
}
