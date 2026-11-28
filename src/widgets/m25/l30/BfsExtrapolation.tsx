import { useState } from 'react';
import { Widget, Segmented, LineChart, Readout, pct } from '@/widgets/kit';
import values from './bfs_results.json';

/** Muestra resultados del experimento BFS ejecutado, no curvas hipotéticas. */
export default function BfsExtrapolation({locale = 'es'}: {locale?: 'es' | 'en'} = {}){
  const en = locale === 'en';
  const [kind,setKind]=useState<'max'|'sum'|'mean'>('max');
  const data:Record<string,{x:number,y:number}[]>=values;
  const series=[{name:(en ? 'Step supervision' : 'Supervisión de pasos'),color:'var(--viz-1)',points:data[`${kind}_pasos`].map(p=>[p.x,p.y] as [number,number])},
                {name:(en ? 'Direct final control' : 'Control final directo'),color:'var(--viz-2)',points:data[`${kind}_final`].map(p=>[p.x,p.y] as [number,number])}];
  return <Widget locale={locale} layout="bottom" hint={en ? 'Change aggregation and compare the fraction of completely correct graphs.' : (en ? 'Change aggregation and compare the fraction of completely correct graphs.' : 'Cambia la agregación y compara la fracción de grafos completamente correctos.')} onReset={()=>setKind('max')}
    controls={<Segmented label={en ? 'Aggregation' : (en ? 'Aggregation' : 'Agregación')} value={kind} onChange={setKind} options={[{value:'max',label:(en ? 'Maximum' : 'Máximo')},{value:'sum',label:(en ? 'Sum' : 'Suma')},{value:'mean',label:(en ? 'Mean' : 'Media')}]}/>}
    readouts={<Readout label={en ? 'Graphs per size' : (en ? 'Graphs per size' : 'Grafos por tamaño')} value="12"/>}>
    <LineChart series={series} x={{label:(en ? 'Number of nodes' : 'Número de nodos'),domain:[16,256]}} y={{domain:[0,1],format:(x:number)=>pct(x)}} height={270}/>
  </Widget>;
}
