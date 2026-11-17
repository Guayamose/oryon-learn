import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
const n=30, sigma=.3;
const theta=Array.from({length:28},(_,i)=>1/(i+1));
function components(p:number){const bias=theta.slice(p).reduce((a,b)=>a+b*b,0);return {bias,variance:(sigma*sigma+bias)*p/(n-p-1)};}
export default function UCurve(){
  const [p,setP]=useState(5), rows=Array.from({length:28},(_,i)=>({p:i,...components(i)})), cur=components(p);
  const points=(f:(v:{p:number,bias:number,variance:number})=>number)=>rows.map(r=>[r.p,f(r)] as [number,number]);
  return <Widget onReset={()=>setP(5)} hint="Modelo gaussiano con n = 30, señal decreciente y coeficientes omitidos: p llega como máximo a 27, donde existe la esperanza usada."
    controls={<Slider label="Número de parámetros p" min={0} max={27} step={1} value={p} onChange={setP}/>}
    readouts={<><Readout label="Sesgo² por coordenadas omitidas" value={num(cur.bias,3)}/><Readout label="Varianza estimada" value={num(cur.variance,3)}/><Readout label="Error en exceso" value={num(cur.bias+cur.variance,3)} emphasis/></>}>
    <LineChart height={260} marker={p} series={[{name:'sesgo²',points:points(r=>r.bias),color:'var(--viz-1)'},{name:'varianza',points:points(r=>r.variance),color:'var(--viz-2)'},{name:'suma',points:points(r=>r.bias+r.variance),color:'var(--viz-3)'}]} x={{label:'p (umbral de interpolación: 30)',domain:[0,30]}} y={{label:'riesgo en exceso',domain:[0,1.8]}}/>
  </Widget>;
}
