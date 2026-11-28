import { useState } from 'react';
import { Widget, Slider, Toggle, Readout, num } from '@/widgets/kit';
import data from './mcl-data.json';

export default function GlobalLocalization({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [time,setTime]=useState(0),[inject,setInject]=useState(true);
  const frame=data.runs[inject?'con':'sin'][time];
  return <Widget layout="bottom" hint={english ? "The jump occurs at step 45. Both trajectories use the same world and sensor noise; move time before and after the jump." : "El salto ocurre en el paso 45. Las dos trayectorias usan el mismo mundo y ruido de sensores; mueve el tiempo antes y después del salto."} onReset={()=>{setTime(0);setInject(true);}}
    controls={<><Slider label={english ? "Time (even steps)" : "Instante (pasos pares)"} value={time} min={0} max={99} step={1} format={v=>String(v*2)} onChange={setTime}/><Toggle label={english ? "Sensor-guided recovery" : "Recuperación guiada por sensor"} checked={inject} onChange={setInject}/></>}
    readouts={<><Readout label={english ? "Best particle error" : "Error de mejor partícula"} value={`${num(frame.error,2)} m`}/><Readout label={english ? "Effective sample size" : "Tamaño efectivo"} value={num(frame.ess,0)}/></>}>
    <svg viewBox="0 0 500 400" role="img" aria-label={english ? "Map with particles, true pose and best particle" : "Mapa con partículas, pose real y mejor partícula"} style={{width:'100%',maxHeight:390}}>
      <rect width="500" height="400" fill="var(--surface-2)"/>
      {data.grid.flatMap((row,y)=>row.map((occupied,x)=>occupied?<rect key={`${x}-${y}`} x={x*20} y={380-y*20} width="20" height="20" fill="var(--ink-2)"/>:null))}
      {frame.particles.map(([x,y],i)=><circle key={i} cx={x*100} cy={400-y*100} r="2.5" fill="var(--viz-1)" opacity="0.6"/>)}
      <circle cx={frame.best[0]*100} cy={400-frame.best[1]*100} r="7" fill="var(--viz-5)"/>
      <circle cx={frame.pose[0]*100} cy={400-frame.pose[1]*100} r="7" fill="var(--viz-3)" stroke="var(--surface)" strokeWidth="2"/>
    </svg>
    <p><span style={{color:'var(--viz-1)'}}>●</span> {english ? "Particles" : "Partículas"} · <span style={{color:'var(--viz-3)'}}>●</span> {english ? "True pose" : "Pose real"} · <span style={{color:'var(--viz-5)'}}>●</span> {english ? "Best particle. Precomputed simulation data." : "Mejor partícula. Datos de simulación precalculados."}</p>
  </Widget>;
}
