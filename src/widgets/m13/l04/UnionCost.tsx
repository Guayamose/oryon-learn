import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
function nreq(k:number,eps:number,delta:number){return Math.ceil(Math.log(2*k/delta)/(2*eps*eps));}
export default function UnionCost(){
  const [eps,setEps]=useState(.05),[power,setPower]=useState(2),[delta,setDelta]=useState(.05), k=10**power;
  const points=Array.from({length:41},(_,i)=>[i/10,nreq(10**(i/10),eps,delta)] as [number,number]);
  const ymax=Math.ceil(points[40][1]/100)*100;
  return <Widget onReset={()=>{setEps(.05);setPower(2);setDelta(.05);}} hint="La familia de candidatos se fija antes de mirar el test. La cota dibujada es bilateral y válida simultáneamente."
    controls={<><Slider label="Precisión ε" min={.02} max={.2} step={.01} value={eps} onChange={setEps} format={v=>num(v,2)}/><Slider label="Número de candidatos" min={0} max={4} step={1} value={power} onChange={setPower} format={v=>String(10**v)}/><Slider label="Probabilidad de fallo δ" min={.01} max={.2} step={.01} value={delta} onChange={setDelta} format={v=>num(v,2)}/></>}
    readouts={<><Readout label="Candidatos" value={String(k)}/><Readout label="n suficiente" value={String(nreq(k,eps,delta))} emphasis/><Readout label="n con un candidato" value={String(nreq(1,eps,delta))}/></>}>
    <LineChart height={250} marker={power} series={[{name:'muestra suficiente',points,color:'var(--viz-1)'}]} x={{label:'log₁₀ número de candidatos',domain:[0,4]}} y={{label:'n suficiente',domain:[0,ymax]}}/>
  </Widget>;
}
