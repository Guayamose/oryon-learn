import { useState } from 'react';
import { Widget, Slider, LineChart, Readout, num } from '@/widgets/kit';

const examples:[number,number][] = [[-2,-3.9],[-1,-2.2],[.5,1.2],[1,1.8],[2,4.3]];
export default function LinearGD() {
  const [n,setN]=useState(3), [eta,setEta]=useState(.1), [query,setQuery]=useState(1.5);
  const data=examples.slice(0,n);
  const gd=eta*data.reduce((sum,[x,y])=>sum+x*y,0)/n;
  const ols=data.reduce((sum,[x,y])=>sum+x*y,0)/data.reduce((sum,[x])=>sum+x*x,0);
  const points=(w:number):[number,number][]=>[[-2.5,-2.5*w],[2.5,2.5*w]];
  return <Widget layout="bottom" hint="La capa lineal usa atención sin softmax y reproduce exactamente un paso de descenso desde cero para esta pérdida; el ajuste es por el origen." onReset={()=>{setN(3);setEta(.1);setQuery(1.5);}}
   controls={<><Slider label="Ejemplos" min={1} max={5} step={1} value={n} onChange={setN}/><Slider label="Tasa η" min={0} max={1} step={.05} value={eta} onChange={setEta}/><Slider label="Consulta x" min={-2} max={2} step={.1} value={query} onChange={setQuery}/></>}
   readouts={<><Readout label="Atención = un paso GD" value={num(gd*query,3)}/><Readout label="Mínimos cuadrados" value={num(ols*query,3)}/></>}>
   <LineChart series={[{name:'Atención / GD',points:points(gd),color:'var(--viz-1)'},{name:'Mínimos cuadrados',points:points(ols),color:'var(--viz-2)',dashed:true},...data.map((p,i)=>({name:`Ejemplo ${i+1}`,points:[p],color:'var(--viz-3)'}))]} x={{label:'x'}} y={{label:'y'}} height={250}/>
  </Widget>;
}
