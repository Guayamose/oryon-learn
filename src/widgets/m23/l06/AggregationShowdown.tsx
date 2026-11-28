import { useState } from 'react';
import { Widget, Slider, Segmented, BarChart, Readout, num } from '@/widgets/kit';

/** Compara reglas sobre puntuaciones hipotéticas editables, no datos empíricos. */
export default function AggregationShowdown({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [x,setX] = useState(0.55);
  const [rule,setRule] = useState<'min'|'prod'|'last'|'mean'>('min');
  const rows = [[0.9,x,0.9],[0.72,0.72],[0.84,0.84,0.84,0.84]];
  const score = (a:number[]) => rule === 'min' ? Math.min(...a) : rule === 'prod' ? a.reduce((v,z)=>v*z,1) : rule === 'last' ? a[a.length-1] : a.reduce((v,z)=>v+z,0)/a.length;
  const values = rows.map(score); const best = values.indexOf(Math.max(...values));
  return <Widget locale={locale} hint={en ? "Change the middle step of A and the rule. Compare the longer C with B." : "Cambia el paso central de A y la regla. Compara C, más larga, con B."} onReset={() => {setX(0.55);setRule('min');}}
    controls={<><Segmented label={en ? "Aggregation" : "Agregación"} value={rule} onChange={setRule} options={[{value:'min',label:(en ? 'Minimum' : 'Mínimo')},{value:'prod',label:(en ? 'Product' : 'Producto')},{value:'last',label:(en ? 'Last' : 'Último')},{value:'mean',label:(en ? 'Mean' : 'Media')}]}/><Slider label={en ? "Middle step of A" : "Paso central de A"} value={x} min={0} max={1} step={0.01} onChange={setX}/></>}
    readouts={<><Readout label={en ? "Selected" : "Seleccionada"} value={['A','B','C'][best]}/><Readout label={en ? "Selected score" : "Puntuación seleccionada"} value={num(values[best],3)}/></>}>
    <p style={{padding:'0 1rem',color:'var(--ink-2)'}}>A: 0.90, {num(x,2)}, 0.90. B: 0.72, 0.72. C: {en ? "four steps of 0.84" : "cuatro pasos de 0.84"}.</p>
    <BarChart data={values.map((value,i)=>({label:['A','B','C'][i],value}))} highlight={['A','B','C'][best]}/>
  </Widget>;
}
