import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import data from './curves.json';
export default function PACRates(){
  const [i,setI]=useState(0), noise=[0,.1,.3,.49][i], rows=data.rows.filter(r=>r.noise===noise);
  const points=rows.map(r=>[Math.log2(r.n),Math.log2(Math.max(r.excess,1e-5))] as [number,number]);
  const y0=points[0][1];
  return <Widget onReset={()=>setI(0)} hint="200 entrenamientos por tamaño. Los ceros observados se sitúan en el suelo 10⁻⁵ para poder dibujarlos; no prueban riesgo nulo."
    controls={<Slider label="Probabilidad de invertir etiqueta" min={0} max={3} step={1} value={i} onChange={setI} format={v=>num([0,.1,.3,.49][v],2)}/>}
    readouts={<><Readout label="Ruido" value={num(noise,2)}/><Readout label="Exceso medio con n=2048" value={num(rows[rows.length-1].excess,5)} emphasis/></>}>
    <LineChart height={260} series={[{name:'exceso medido',points,color:'var(--viz-1)'},{name:'referencia 1/n',points:[[5,y0],[11,y0-6]],color:'var(--viz-2)',dashed:true},{name:'referencia 1/√n',points:[[5,y0],[11,y0-3]],color:'var(--viz-3)',dashed:true}]} x={{label:'log₂ n',domain:[5,11]}} y={{label:'log₂ exceso (suelo 10⁻⁵)',domain:[-17,0]}}/>
  </Widget>;
}
