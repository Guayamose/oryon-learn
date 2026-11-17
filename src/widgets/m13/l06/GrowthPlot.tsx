import { useState } from 'react';
import { Widget, Segmented, Readout, LineChart } from '@/widgets/kit';
import data from './growth.json';
type Kind='interval'|'half'|'rect';
export default function GrowthPlot(){
  const [kind,setKind]=useState<Kind>('interval'), dim=kind==='interval'?2:kind==='half'?3:4;
  const measured=(r:typeof data[number])=>kind==='interval'?r.intervals:kind==='half'?r.halfplanes:r.rect_generic_max;
  const bound=(r:typeof data[number])=>kind==='interval'?r.sauer2:kind==='half'?r.sauer3:r.sauer4;
  const series=[{name:kind==='rect'?'máximo en permutaciones':'crecimiento exacto',points:data.map(r=>[r.n,Math.log2(measured(r))] as [number,number]),color:'var(--viz-1)'},{name:'cota de Sauer',points:data.map(r=>[r.n,Math.log2(bound(r))] as [number,number]),color:'var(--viz-2)',dashed:true},{name:'todos los etiquetados',points:data.map(r=>[r.n,r.n] as [number,number]),color:'var(--viz-3)',dashed:true}];
  return <Widget onReset={()=>setKind('interval')} hint="Los rectángulos se enumeraron para todos los órdenes de coordenadas distintos con n ≤ 7. La curva es un máximo entre esas configuraciones genéricas."
    controls={<Segmented label="Clase" value={kind} onChange={setKind} options={[{value:'interval',label:'Intervalos'},{value:'half',label:'Semiplanos'},{value:'rect',label:'Rectángulos'}]}/>}
    readouts={<><Readout label="Dimensión VC" value={String(dim)}/><Readout label="Etiquetados para n=7" value={String(measured(data[6]))}/><Readout label="Cota de Sauer para n=7" value={String(bound(data[6]))} emphasis/></>}>
    <LineChart height={250} series={series} x={{label:'n puntos',domain:[1,7]}} y={{label:'log₂ número de etiquetados',domain:[0,7]}}/>
  </Widget>;
}
