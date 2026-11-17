import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {model,points,tik,tv,norm,N} from './lib';
/** Compara dos penalizaciones cuadráticas y TV resuelta mediante ADMM. */
export default function TVComparison(){
 const [p,setP]=useState(-1.7),[noise,setNoise]=useState(.02);
 const m=useMemo(()=>model(noise),[noise]),lambda=10**p;
 const sol=useMemo(()=>({zero:tik(m.b,lambda),one:tik(m.b,lambda,1),total:tv(m.b,lambda,100)}),[m,lambda]);
 const err=(x:number[])=>norm(x.map((v,i)=>v-m.truth[i]))/Math.sqrt(N);
 return <Widget layout="bottom" hint="Cambia λ y compara el redondeo cuadrático con las mesetas que produce TV. ADMM muestra sus residuos primal y dual." onReset={()=>{setP(-1.7);setNoise(.02);}} controls={<><Slider label="log₁₀ λ" value={p} min={-3} max={-.3} step={.1} onChange={setP}/><Slider label="Desviación típica del ruido" value={noise} min={.002} max={.08} step={.002} onChange={setNoise}/></>} readouts={<><Readout label="RMSE Tikhonov orden 0" value={err(sol.zero).toFixed(3)}/><Readout label="RMSE Tikhonov orden 1" value={err(sol.one).toFixed(3)}/><Readout label="RMSE TV" value={err(sol.total.x).toFixed(3)}/><Readout label="Residuo primal ADMM" value={sol.total.primal.toExponential(2)}/><Readout label="Residuo dual ADMM" value={sol.total.dual.toExponential(2)}/></>}>
 <LineChart height={300} x={{label:'posición periódica'}} series={[{name:'Referencia',points:points(m.truth),color:'var(--ink-2)',dashed:true},{name:'Orden 0',points:points(sol.zero),color:'var(--viz-1)'},{name:'Orden 1',points:points(sol.one),color:'var(--viz-2)'},{name:'TV (100 pasos)',points:points(sol.total.x),color:'var(--viz-5)'}]}/>
 </Widget>;
}
