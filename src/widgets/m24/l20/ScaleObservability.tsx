import { useState } from 'react';
import { Widget, Segmented, Slider, Readout, num } from '@/widgets/kit';
import data from './visual-data.json';
type Mode='visual'|'imu'|'stereo';
const sx=(x:number)=>45+75*x,sy=(y:number)=>370-75*y;
const path=(p:number[][],n:number)=>p.slice(0,n+1).map(([x,y])=>`${sx(x)},${sy(y)}`).join(' ');
export default function ScaleObservability(){
 const [mode,setMode]=useState<Mode>('visual'),[step,setStep]=useState(60);const truth=data.scale.truth,estimate=data.scale[mode];
 const error=Math.hypot(estimate[step][0]-truth[step][0],estimate[step][1]-truth[step][1]);
 return <Widget layout="bottom" hint="La IMU se integra con orientación, gravedad y velocidad inicial conocidas; estéreo usa un punto de profundidad conocida solo para generar su disparidad simulada." onReset={()=>{setMode('visual');setStep(60);}}
  controls={<><Segmented label="Referencia de escala" value={mode} onChange={setMode} options={[{value:'visual',label:'Monocular'},{value:'imu',label:'IMU simplificada'},{value:'stereo',label:'Estéreo'}]}/><Slider label="Tiempo (s)" value={step} min={0} max={100} step={1} format={v=>num(v/10,1)} onChange={setStep}/></>}
  readouts={<Readout label="Error de posición" value={`${num(error,3)} m`}/> }>
  <svg viewBox="0 0 400 400" role="img" aria-label="Trayectorias estimada y verdadera con referencia de escala" style={{width:'100%',maxHeight:380}}>
   <rect x="20" y="20" width="360" height="360" fill="var(--surface-2)"/>
   <polyline points={path(truth,step)} fill="none" stroke="var(--ink-2)" strokeWidth="2" strokeDasharray="5 5"/>
   <polyline points={path(estimate,step)} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>
   <circle cx={sx(estimate[step][0])} cy={sy(estimate[step][1])} r="5" fill="var(--viz-1)"/>
  </svg>
  <p><span style={{color:'var(--viz-1)'}}>━</span> Estimación · línea discontinua: verdad simulada. La escala monocular deriva por construcción; no representa la salida de un sistema SLAM real.</p>
 </Widget>;
}
