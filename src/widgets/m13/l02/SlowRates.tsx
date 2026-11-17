import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './data.json';
export default function SlowRates(){
  const [i,setI]=useState(0), freq=[1,3,7][i];
  const rows=data.knn.filter(r=>r.freq===freq);
  const points=rows.map(r=>[Math.log2(r.n),r.risk] as [number,number]);
  return <Widget onReset={()=>setI(0)} hint="Cada curva promedia 50 muestras independientes; la rejilla de test integra la pérdida condicional conocida."
    controls={<Slider label="Frecuencia de las regiones" min={0} max={2} step={1} value={i} onChange={setI} format={v=>String([1,3,7][v])}/>}
    readouts={<><Readout label="Riesgo de Bayes" value="0.100"/><Readout label="Riesgo medio con n = 1024" value={num(rows[rows.length-1].risk,3)} emphasis/></>}>
    <LineChart height={260} series={[{name:'k-NN, k = ⌊√n⌋',points,color:'var(--viz-1)'},{name:'Bayes',points:[[5,.1],[10,.1]],color:'var(--viz-2)'}]} x={{label:'log₂ n',domain:[5,10]}} y={{label:'riesgo 0-1 medio',domain:[.08,.55]}}/>
  </Widget>;
}
