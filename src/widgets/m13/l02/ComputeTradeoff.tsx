import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './data.json';
export default function ComputeTradeoff(){
  const [i,setI]=useState(4), row=data.logistic[i];
  const points=(key:'estimation'|'optimization')=>data.logistic.map(r=>[Math.log2(r.n),r[key]] as [number,number]);
  const total=data.logistic.map(r=>[Math.log2(r.n),r.estimation+r.optimization] as [number,number]);
  return <Widget onReset={()=>setI(4)} hint="El presupuesto es 8192 gradientes individuales. La diferencia poblacional debida a optimizar menos puede ser negativa."
    controls={<Slider label="Número de ejemplos" min={0} max={8} step={1} value={i} onChange={setI} format={v=>String(data.logistic[v].n)}/>}
    readouts={<><Readout label="Pasadas de SGD" value={String(row.passes)}/><Readout label="Aproximación (modelo correcto)" value="0"/><Readout label="Estimación media" value={num(row.estimation,5)}/><Readout label="Diferencia por optimización" value={num(row.optimization,5)}/><Readout label="Exceso total medio" value={num(row.estimation+row.optimization,5)} emphasis/></>}>
    <LineChart height={260} series={[{name:'estimación',points:points('estimation'),color:'var(--viz-1)'},{name:'optimización',points:points('optimization'),color:'var(--viz-2)'},{name:'exceso total',points:total,color:'var(--viz-3)'}]} x={{label:'log₂ n',domain:[5,13]}} y={{label:'riesgo logístico en exceso',domain:[-.002,.025]}}/>
  </Widget>;
}
