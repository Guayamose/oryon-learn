import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import data from './slam-data.json';
const sx=(x:number)=>80+x*36, sy=(y:number)=>260-y*36;
export default function SlamCovariance({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
 const [time,setTime]=useState(0);const f=data.ekf[time];
 return <Widget layout="bottom" hint={english ? "Covariance comes from EKF-SLAM with known identities and does not by itself indicate actual error." : "La covarianza proviene de un EKF-SLAM con identidades conocidas, no indica por sí sola el error real."} onReset={()=>setTime(0)} controls={<Slider label={english ? "Step" : "Paso"} value={time} min={0} max={52} step={1} format={v=>String(v*2)} onChange={setTime}/>} readouts={<Readout label={english ? "Pose NEES" : "NEES de pose"} value={num(f.nees,2)}/> }>
  <div style={{display:'flex',flexWrap:'wrap',gap:12}}>
  <svg viewBox="0 0 320 300" role="img" aria-label={english ? "Trajectory and landmark ellipses" : "Trayectoria y elipses de landmarks"} style={{flex:'1 1 260px',width:'100%',maxHeight:370}}>
   <text x="40" y="20" fill="var(--ink)">{english ? "Map and trajectory" : "Mapa y trayectoria"}</text>
   <rect x="25" y="28" width="270" height="250" fill="var(--surface-2)" stroke="var(--line-strong)"/>
   <polyline points={f.path.map(p=>`${sx(p[0])},${sy(p[1])}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
   {data.landmarks.map(([x,y],i)=><path key={i} d={`M ${sx(x)-4} ${sy(y)-4} l 8 8 m -8 0 l 8 -8`} stroke="var(--ink)" strokeWidth="2"/>)}
   {f.ellipses.map(([x,y,a,b,theta],i)=><g key={i}><ellipse cx={sx(x)} cy={sy(y)} rx={a*36} ry={b*36} transform={`rotate(${-theta*180/Math.PI} ${sx(x)} ${sy(y)})`} fill="var(--viz-5)" fillOpacity="0.2" stroke="var(--viz-5)"/><circle cx={sx(x)} cy={sy(y)} r="3" fill="var(--viz-5)"/></g>)}
   <circle cx={sx(f.truth[0])} cy={sy(f.truth[1])} r="5" fill="var(--viz-3)"/><circle cx={sx(f.pose[0])} cy={sy(f.pose[1])} r="4" fill="var(--viz-1)"/>
  </svg>
  <svg viewBox="0 0 300 300" role="img" aria-label={english ? "Pose and landmark correlation matrix" : "Matriz de correlación de pose y landmarks"} style={{flex:'1 1 260px',width:'100%',maxHeight:370}}>
   <text x="20" y="20" fill="var(--ink)">{english ? "State correlation" : "Correlación del estado"}</text>
   {f.corr.flatMap((row,i)=>row.map((v,j)=><rect key={`${i}-${j}`} x={20+j*20} y={38+i*20} width="19" height="19" fill={v>=0?'var(--viz-1)':'var(--viz-5)'} opacity={0.08+Math.abs(v)*0.92}/>))}
   <text x="20" y="280" fill="var(--ink-2)" fontSize="12">{english ? "pose (3), then 4 landmarks (2 each)" : "pose (3), luego 4 landmarks (2 cada uno)"}</text>
  </svg>
  </div>
  <p><span style={{color:'var(--viz-1)'}}>●</span> {english ? "Estimate" : "Estimación"} · <span style={{color:'var(--viz-3)'}}>●</span> {english ? "Truth" : "Verdad"} · <span style={{color:'var(--viz-5)'}}>●</span> {english ? "Estimated landmark and 2σ ellipse · × true landmark. Matrix:" : "Landmark estimado y elipse 2σ · × landmark real. Matriz:"} <span style={{color:'var(--viz-1)'}}>■</span> {english ? "positive," : "positiva,"} <span style={{color:'var(--viz-5)'}}>■</span> {english ? "negative." : "negativa."}</p>
 </Widget>;
}
