import { useState } from 'react';
import { LineChart, Readout, Segmented, Widget } from '@/widgets/kit';
import data from './bellman_results.json';

export default function BellmanExtrapolation({locale = 'es'}: {locale?: 'es' | 'en'} = {}){
  const en = locale === 'en';
  const [kind,setKind]=useState<'min'|'sum'|'mean'>('min');
  const values:Record<string,{x:number,y:number}[]>=data.results;
  const series=[{name:(en ? 'Per-step supervision' : 'Supervisión por paso'),color:'var(--viz-1)',points:values[`${kind}_pasos`].map(p=>[p.x,p.y] as [number,number])},
    {name:(en ? 'Final distance only' : 'Solo distancia final'),color:'var(--viz-2)',points:values[`${kind}_final`].map(p=>[p.x,p.y] as [number,number])}];
  return <Widget locale={locale} layout="bottom" hint={en ? 'Compare mean absolute distance of free rollouts against 32 exact relaxations.' : (en ? 'Compare mean absolute distance of free rollouts against 32 exact relaxations.' : 'Compara la distancia media absoluta de los rollouts libres frente a 32 relajaciones exactas.')} onReset={()=>setKind('min')}
    controls={<Segmented label={en ? 'Aggregation' : (en ? 'Aggregation' : 'Agregación')} value={kind} onChange={setKind} options={[{value:'min',label:(en ? 'Minimum' : 'Mínimo')},{value:'sum',label:(en ? 'Sum' : 'Suma')},{value:'mean',label:(en ? 'Mean' : 'Media')}]}/>}
    readouts={<><Readout label={en ? 'Graphs per size' : (en ? 'Graphs per size' : 'Grafos por tamaño')} value="12"/><Readout label={en ? 'Free steps' : (en ? 'Free steps' : 'Pasos libres')} value="32"/></>}>
    <LineChart series={series} x={{label:(en ? 'Number of nodes' : 'Número de nodos'),domain:[16,256]}} y={{domain:[0,1.7]}} height={270}/>
  </Widget>;
}
