import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import data from './visual-data.json';
export default function PreintegratedBias({ locale = 'es' }: { locale?: 'es' | 'en' }){
 const english = locale === 'en';
 const [i,setI]=useState(10),v=data.pre[i],baseline=160;
 return <Widget layout="bottom" hint={english ? "Measurements are 100 synthetic 0.01 s samples. The bias Jacobian was calculated by central differences at nominal bias." : "Las medidas son 100 muestras sintéticas de 0.01 s. El jacobiano del sesgo se calculó por diferencias centrales en el sesgo nominal."} onReset={()=>setI(10)}
  controls={<Slider label={english ? "Change in x gyro bias (rad/s)" : "Cambio del sesgo de giro x (rad/s)"} value={i} min={0} max={20} step={1} format={j=>num(data.pre[j].bias,2)} onChange={setI}/>}
  readouts={<><Readout label={english ? "Angular error" : "Error angular"} value={`${num(v.rotError,6)} rad`}/><Readout label="Error Δv" value={`${num(v.vError,5)} m/s`}/><Readout label="Error Δp" value={`${num(v.pError,5)} m`}/></>}>
  <svg viewBox="0 0 400 250" role="img" aria-label={english ? "Exact and approximate preintegrated velocity components" : "Componentes de velocidad preintegrada exacta y aproximada"} style={{width:'100%',maxHeight:300}}>
   <line x1="20" y1={baseline} x2="380" y2={baseline} stroke="var(--ink-2)"/>
   {['x','y','z'].map((label,k)=><g key={label}><rect x={55+110*k} y={baseline-Math.max(0,v.exactV[k])*13} width="25" height={Math.abs(v.exactV[k])*13} fill="var(--viz-1)"/><rect x={83+110*k} y={baseline-Math.max(0,v.correctedV[k])*13} width="25" height={Math.abs(v.correctedV[k])*13} fill="none" stroke="var(--viz-5)" strokeWidth="2" strokeDasharray="4 2"/><text x={82+110*k} y="205" textAnchor="middle" fill="var(--ink)">Δv{label}</text></g>)}
  </svg>
  <p><span style={{color:'var(--viz-1)'}}>■</span> {english ? "Reintegration" : "Reintegración"} · <span style={{color:'var(--viz-5)'}}>□</span> {english ? "First-order correction (dashed outline). Errors compare rotation, velocity and position, not a measured trajectory." : "Corrección de primer orden (contorno discontinuo). Los errores comparan rotación, velocidad y posición, no una trayectoria medida."}</p>
 </Widget>;
}
