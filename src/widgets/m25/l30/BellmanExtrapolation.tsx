import { useState } from 'react';
import { LineChart, Readout, Segmented, Widget } from '@/widgets/kit';
import data from './bellman_results.json';

export default function BellmanExtrapolation(){
  const [kind,setKind]=useState<'min'|'sum'|'mean'>('min');
  const values:Record<string,{x:number,y:number}[]>=data.results;
  const series=[{name:'Supervisión por paso',color:'var(--viz-1)',points:values[`${kind}_pasos`].map(p=>[p.x,p.y] as [number,number])},
    {name:'Solo distancia final',color:'var(--viz-2)',points:values[`${kind}_final`].map(p=>[p.x,p.y] as [number,number])}];
  return <Widget layout="bottom" hint="Compara la distancia media absoluta de los rollouts libres frente a 32 relajaciones exactas." onReset={()=>setKind('min')}
    controls={<Segmented label="Agregación" value={kind} onChange={setKind} options={[{value:'min',label:'Mínimo'},{value:'sum',label:'Suma'},{value:'mean',label:'Media'}]}/>}
    readouts={<><Readout label="Grafos por tamaño" value="12"/><Readout label="Pasos libres" value="32"/></>}>
    <LineChart series={series} x={{label:'Número de nodos',domain:[16,256]}} y={{domain:[0,1.7]}} height={270}/>
  </Widget>;
}
