import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {pendulum} from './lib';
export default function PendulumComparison(){
 const [dt,setDt]=useState(.2),[sigma,setSigma]=useState(.5),v=useMemo(()=>pendulum(dt,sigma),[dt,sigma]),pts=(a:number[])=>a.map((x,i)=>[i+1,x] as [number,number]);
 const avg=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;
 return <Widget layout="bottom" hint="Cambia el paso y la incertidumbre inicial. Compara esta realización; un filtro no es siempre superior al otro." onReset={()=>{setDt(.2);setSigma(.5);}} controls={<><Slider label="Paso Δt" min={.05} max={.5} step={.05} value={dt} onChange={setDt}/><Slider label="Desviación inicial del ángulo" min={.1} max={1.2} step={.1} value={sigma} onChange={setSigma}/></>} readouts={<><Readout label="NEES media temporal EKF" value={avg(v.neesE).toFixed(2)}/><Readout label="NEES media temporal UKF" value={avg(v.neesU).toFixed(2)}/></>}>
 <LineChart height={270} x={{label:'paso'}} y={{label:'ángulo (rad)'}} series={[{name:'Ángulo verdadero',points:pts(v.truth),color:'var(--ink-2)'},{name:'EKF',points:pts(v.ekf),color:'var(--viz-2)'},{name:'UKF',points:pts(v.ukf),color:'var(--viz-1)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Péndulo sintético amortiguado, discretización Euler y medida sin(θ) con desviación 0.2; ruido de estado y semilla 55 fijos. El seno es ambiguo y los ángulos se envuelven; las líneas pueden saltar al cruzar ±π. La NEES temporal de una sola trayectoria no es una prueba χ² independiente.</p>
 </Widget>;
}
