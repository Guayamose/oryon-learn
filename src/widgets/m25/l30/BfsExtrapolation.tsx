import { useState } from 'react';
import { Widget, Segmented, LineChart, Readout, pct } from '@/widgets/kit';
import values from './bfs_results.json';

/** Muestra resultados del experimento BFS ejecutado, no curvas hipotéticas. */
export default function BfsExtrapolation(){
  const [kind,setKind]=useState<'max'|'sum'|'mean'>('max');
  const data:Record<string,{x:number,y:number}[]>=values;
  const series=[{name:'Supervisión de pasos',color:'var(--viz-1)',points:data[`${kind}_pasos`].map(p=>[p.x,p.y] as [number,number])},
                {name:'Control final directo',color:'var(--viz-2)',points:data[`${kind}_final`].map(p=>[p.x,p.y] as [number,number])}];
  return <Widget layout="bottom" hint="Cambia la agregación y compara la fracción de grafos completamente correctos." onReset={()=>setKind('max')}
    controls={<Segmented label="Agregación" value={kind} onChange={setKind} options={[{value:'max',label:'Máximo'},{value:'sum',label:'Suma'},{value:'mean',label:'Media'}]}/>}
    readouts={<Readout label="Grafos por tamaño" value="12"/>}>
    <LineChart series={series} x={{label:'Número de nodos',domain:[16,256]}} y={{domain:[0,1],format:(x:number)=>pct(x)}} height={270}/>
  </Widget>;
}
