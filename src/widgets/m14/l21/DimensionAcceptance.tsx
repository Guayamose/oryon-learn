import { useState } from 'react';
import { Widget,LineChart,Slider,Readout,num } from '@/widgets/kit';
import data from './acceptance.json';
export default function DimensionAcceptance(){
 const [index,setIndex]=useState(4),r=data[index];
 const series=[{name:'Escala fija 1',color:'var(--viz-1)',points:data.map(v=>[v.d,v.fixed] as [number,number])},{name:'2.38 / √d',color:'var(--viz-2)',points:data.map(v=>[v.d,v.scaled] as [number,number])}];
 return <Widget layout="bottom" hint="Mueve el índice de dimensión. Las tasas son promedios Monte Carlo con 10.000 pares por dimensión; las tasas muy pequeñas se estiman con mucha incertidumbre." onReset={()=>setIndex(4)} controls={<Slider label="Índice de dimensión" min={0} max={data.length-1} step={1} value={index} onChange={setIndex}/>} readouts={<><Readout label="Dimensión" value={String(r.d)}/><Readout label="Aceptación escala fija" value={num(r.fixed,4)}/><Readout label="Aceptación escala 2.38/√d" value={num(r.scaled,4)}/></>}>
 <LineChart series={series} x={{label:'Dimensión d'}} y={{label:'Aceptación media'}} height={260}/>
 </Widget>;
}
