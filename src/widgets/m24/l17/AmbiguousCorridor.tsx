import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

export default function AmbiguousCorridor({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const english = locale === 'en';
  const [t,setT]=useState(0);
  // Two clusters of particles follow the same odometry. A noisy absolute
  // observation at t=3 favors the right cluster by 9:1.
  const variance=36/(2*Math.log(9)), priorVariance=0.1;
  const left=2+0.1*t, right=8+0.1*t;
  const p=t<3?0.5:1/(1+Math.exp(-36/(2*variance)));
  const ekf=left+(t<3?0:priorVariance/(priorVariance+variance)*6);
  const sx=(x:number)=>20+48*x;
  return <Widget layout="bottom" hint={english ? "Advance to the absolute observation. The 60 particles start at two positions and the EKF at the wrong door; all receive the same odometry." : "Avanza hasta la observación absoluta. Las 60 partículas parten de dos posiciones y el EKF de la puerta equivocada; todos reciben la misma odometría."} onReset={()=>setT(0)}
    controls={<Slider label={english ? "Observations" : "Observaciones"} value={t} min={0} max={4} step={1} onChange={setT}/>}
    readouts={<><Readout label={english ? "Correct door weight" : "Peso puerta correcta"} value={num(p,2)}/><Readout label={english ? "Wrong door weight" : "Peso puerta equivocada"} value={num(1-p,2)}/></>}>
    <svg viewBox="0 0 500 180" role="img" aria-label={english ? "Two position hypotheses in a corridor" : "Dos hipótesis de posición en un pasillo"} style={{width:'100%',maxHeight:250}}>
      <rect x="20" y="45" width="460" height="90" fill="var(--surface-2)" stroke="var(--ink-2)"/>
      {[sx(left),sx(right)].map(x=><g key={x}><rect x={x-18} y="40" width="36" height="10" fill="var(--viz-2)"/><line x1={x} y1="53" x2={x} y2="130" stroke="var(--ink-2)" strokeDasharray="4 5"/></g>)}
      <circle cx={sx(left)} cy="90" r={8+20*(1-p)} fill="var(--viz-1)" opacity="0.7"/><circle cx={sx(right)} cy="90" r={8+20*p} fill="var(--viz-1)" opacity="0.7"/>
      <path d={`M ${sx(ekf)} 125 l -9 14 h 18 z`} fill="var(--viz-5)"/>
      <text x={sx(left)} y="166" textAnchor="middle" fill="var(--ink)">EKF</text><text x={sx(right)} y="166" textAnchor="middle" fill="var(--ink)">{english ? "True pose" : "Pose real"}</text>
    </svg>
    <p>{english ? "Circles group particles and their area is not to scale: radius indicates weight. The triangle is the EKF mean, which corrects little because it started with small variance." : "Los círculos agrupan las partículas y su área no está a escala: su radio indica peso. El triángulo es la media EKF, que corrige poco al haber partido con varianza pequeña."}</p>
  </Widget>;
}
