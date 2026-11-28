import { useState } from 'react';
import { Widget, Player, useStepper, Toggle, Readout, num } from '@/widgets/kit';
import data from './pose-data.json';
const sx=(x:number)=>90+75*x,sy=(y:number)=>365-70*y;
const poly=(points:number[][])=>points.map(([x,y])=>`${sx(x)},${sy(y)}`).join(' ');
export default function GraphRelaxation({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const stepper=useStepper(data.iterations.length,{interval:650});const [filter,setFilter]=useState(true);const frame=data.iterations[stepper.step];
 return <Widget layout="bottom" hint={english ? "The comparison filter corrects only the last pose. The optimizer re-estimates every pose except the first, fixed as reference." : "El filtro de la comparación solo corrige la última pose. El optimizador reestima todas las poses salvo la primera, fijada como referencia."} onReset={()=>{stepper.reset();setFilter(true);}}
  controls={<><Player stepper={stepper} label={s=>`${english ? "iteration" : "iteración"} ${s}`}/><Toggle label={english ? "Show pose filter" : "Mostrar filtro de pose"} checked={filter} onChange={setFilter}/></>}
  readouts={<><Readout label={english ? "Weighted cost" : "Coste ponderado"} value={num(frame.cost,2)}/><Readout label={english ? "Trajectory RMS" : "RMS de trayectoria"} value={`${num(frame.rmse,3)} m`}/></>}>
  <svg viewBox="0 0 450 450" role="img" aria-label={english ? "True, optimized and filtered trajectories" : "Trayectorias verdadera, optimizada y filtrada"} style={{width:'100%',maxHeight:390}}>
   <rect x="20" y="20" width="410" height="410" fill="var(--surface-2)"/>
   <polyline points={poly(data.truth)} fill="none" stroke="var(--ink-2)" strokeWidth="2" strokeDasharray="6 5"/>
   {filter&&<polyline points={poly(data.filter)} fill="none" stroke="var(--viz-2)" strokeWidth="2"/>}
   <polyline points={poly(frame.poses)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>
   {frame.poses.map(([x,y],i)=><circle key={i} cx={sx(x)} cy={sy(y)} r="2.5" fill="var(--viz-1)"/>)}
  </svg>
  <p><span style={{color:'var(--viz-1)'}}>━</span> {english ? "Graph" : "Grafo"} · <span style={{color:'var(--viz-2)'}}>━</span> {english ? "Filter · dashed line: truth. The correct closure is included from the first iteration." : "Filtro · línea discontinua: verdad. El cierre correcto se incluye desde la primera iteración."}</p>
 </Widget>;
}
