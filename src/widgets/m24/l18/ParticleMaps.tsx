import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import data from './slam-data.json';
const sx=(x:number)=>120+x*60,sy=(y:number)=>330-y*60;
export default function ParticleMaps({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
 const [time,setTime]=useState(0),f=data.fast[time];
 const colors=['var(--viz-1)','var(--viz-2)','var(--viz-3)','var(--viz-4)','var(--viz-5)','var(--viz-6)'];
 return <Widget layout="bottom" hint={english ? "Advance to see how resampling reduces the number of initial ancestors. Six particles from a run with 100 are shown." : "Avanza para ver cómo remuestrear reduce el número de antepasados iniciales. Se muestran seis partículas de una ejecución con 100."} onReset={()=>setTime(0)} controls={<Slider label={english ? "Step" : "Paso"} value={time} min={0} max={52} step={1} format={v=>String(v*2)} onChange={setTime}/>} readouts={<><Readout label={english ? "Initial ancestors" : "Antepasados iniciales"} value={String(f.ancestors)}/><Readout label={english ? "Effective sample size" : "Tamaño efectivo"} value={num(f.ess,0)}/><Readout label={english ? "Mean error" : "Error de media"} value={`${num(f.error,2)} m`}/></>}>
  <svg viewBox="0 0 500 400" role="img" aria-label={english ? "Six particle trajectories with their landmark maps" : "Seis trayectorias de partículas con sus mapas de landmarks"} style={{width:'100%',maxHeight:390}}>
   <rect x="20" y="20" width="450" height="350" fill="var(--surface-2)"/>
   {f.paths.map((path,i)=><g key={i}><polyline points={path.map(p=>`${sx(p[0])},${sy(p[1])}`).join(' ')} fill="none" stroke={colors[i]} strokeWidth="2" opacity="0.8"/>{f.maps[i].map(([x,y],j)=><circle key={j} cx={sx(x)} cy={sy(y)} r="4" fill={colors[i]} opacity="0.8"/>)}</g>)}
   {data.landmarks.map(([x,y],i)=><path key={i} d={`M ${sx(x)-5} ${sy(y)-5} l 10 10 m -10 0 l 10 -10`} stroke="var(--ink)" strokeWidth="2"/>)}
   <circle cx={sx(f.truth[0])} cy={sy(f.truth[1])} r="6" fill="var(--ink)"/>
  </svg>
  <p>{english ? "Each color represents a trajectory and its own map; × marks true landmarks and the large dot is true pose. Colors can overlap when histories share ancestors." : "Cada color corresponde a una trayectoria y su propio mapa; × son landmarks verdaderos y el punto grande es la pose verdadera. Los colores pueden superponerse cuando las historias comparten antepasados."}</p>
 </Widget>;
}
