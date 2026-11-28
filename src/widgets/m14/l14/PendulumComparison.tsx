import type { Locale } from '@/lib/i18n';
import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,LineChart} from '@/widgets/kit';
import {pendulum} from './lib';
import {useWidgetLocale} from '@/widgets/kit/locale';
export default function PendulumComparison({ locale: localeOverride }: { locale?: Locale } = {}){
 const en=useWidgetLocale(localeOverride)==='en';
 const [dt,setDt]=useState(.2),[sigma,setSigma]=useState(.5),v=useMemo(()=>pendulum(dt,sigma),[dt,sigma]),pts=(a:number[])=>a.map((x,i)=>[i+1,x] as [number,number]);
 const avg=(a:number[])=>a.reduce((s,x)=>s+x,0)/a.length;
 return <Widget locale={localeOverride} layout="bottom" hint={en?'Change the step and initial uncertainty. Compare this realization; neither filter is always superior.':'Cambia el paso y la incertidumbre inicial. Compara esta realización; un filtro no es siempre superior al otro.'} onReset={()=>{setDt(.2);setSigma(.5);}} controls={<><Slider label={en?'Step Δt':'Paso Δt'} min={.05} max={.5} step={.05} value={dt} onChange={setDt}/><Slider label={en?'Initial angle standard deviation':'Desviación inicial del ángulo'} min={.1} max={1.2} step={.1} value={sigma} onChange={setSigma}/></>} readouts={<><Readout label={en?'EKF time-averaged NEES':'NEES media temporal EKF'} value={avg(v.neesE).toFixed(2)}/><Readout label={en?'UKF time-averaged NEES':'NEES media temporal UKF'} value={avg(v.neesU).toFixed(2)}/></>}>
 <LineChart height={270} x={{label:en?'step':'paso'}} y={{label:en?'angle (rad)':'ángulo (rad)'}} series={[{name:en?'True angle':'Ángulo verdadero',points:pts(v.truth),color:'var(--ink-2)'},{name:'EKF',points:pts(v.ekf),color:'var(--viz-2)'},{name:'UKF',points:pts(v.ukf),color:'var(--viz-1)'}]}/>
 <p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en?'Synthetic damped pendulum, Euler discretization and sin(θ) measurement with standard deviation 0.2; fixed state noise and seed 55. Sine is ambiguous and angles wrap; lines can jump across ±π. Time-averaged NEES of one trajectory is not an independent χ² test.':'Péndulo sintético amortiguado, discretización Euler y medida sin(θ) con desviación 0.2; ruido de estado y semilla 55 fijos. El seno es ambiguo y los ángulos se envuelven; las líneas pueden saltar al cruzar ±π. La NEES temporal de una sola trayectoria no es una prueba χ² independiente.'}</p>
 </Widget>;
}
