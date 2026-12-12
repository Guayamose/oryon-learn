import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import frames from './particle.json';

/** Comparación de trayectorias guardadas de los dos modelos entrenados en la lección. */
export default function ParticleRollout({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [step,setStep]=useState(100);
  const [model,setModel]=useState<'clean'|'noisy'>('noisy');
  const frame=frames[step/5];
  const truth=frame.truth, prediction=frame[model];
  const project=(p:number[])=>[r2(200+115*p[0]),r2(150-115*p[1])];
  return <Widget locale={locale} hint={en?"Advance the rollout and change the model. Lines connect each particle to its prediction.":"Avanza en el rollout y cambia el modelo. Las líneas unen cada partícula con su predicción."} onReset={()=>{setStep(100);setModel('noisy');}}
    controls={<><Segmented label={en?"Training":"Entrenamiento"} value={model} onChange={setModel} options={[{value:'clean',label:en?'Without noise':'Sin ruido'},{value:'noisy',label:en?'With noise':'Con ruido'}]}/>
      <Slider label={en?"Step":"Paso"} min={0} max={1000} step={5} value={step} onChange={setStep}/></>}
    readouts={<Readout label={en?"Position RMSE":"RMSE de posición"} value={num(model==='clean'?frame.error_clean:frame.error_noisy,3)}/> }>
    <Legend items={[{label:en?'reference (circle)':'referencia (círculo)',color:'var(--ink-2)',kind:'dot'},{label:en?'model (square)':'modelo (cuadrado)',color:'var(--viz-5)',kind:'area'}]}/>
    <svg viewBox="0 0 400 300" style={{width:'100%',display:'block'}} role="img" aria-label={en?"Comparison of reference and simulated particles":"Comparación de partículas de referencia y simuladas"}>
      <line x1="200" x2="200" y1="25" y2="275" stroke="var(--viz-grid)"/><line x1="60" x2="340" y1="150" y2="150" stroke="var(--viz-grid)"/>
      {truth.map((p,i)=>{const a=project(p),b=project(prediction[i]);return <g key={i}><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--line-strong)" strokeDasharray="4 3"/><circle cx={a[0]} cy={a[1]} r="5" fill="var(--ink-2)"/><rect x={b[0]-4} y={b[1]-4} width="8" height="8" fill="var(--viz-5)"/></g>;})}
    </svg>
  </Widget>;
}
