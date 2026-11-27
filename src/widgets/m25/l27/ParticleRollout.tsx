import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, Legend, num, r2 } from '@/widgets/kit';
import frames from './particle.json';

/** Comparación de trayectorias guardadas de los dos modelos entrenados en la lección. */
export default function ParticleRollout(){
  const [step,setStep]=useState(100);
  const [model,setModel]=useState<'clean'|'noisy'>('noisy');
  const frame=frames[step/5];
  const truth=frame.truth, prediction=frame[model];
  const project=(p:number[])=>[r2(200+115*p[0]),r2(150-115*p[1])];
  return <Widget hint="Avanza en el rollout y cambia el modelo. Las líneas unen cada partícula con su predicción." onReset={()=>{setStep(100);setModel('noisy');}}
    controls={<><Segmented label="Entrenamiento" value={model} onChange={setModel} options={[{value:'clean',label:'Sin ruido'},{value:'noisy',label:'Con ruido'}]}/>
      <Slider label="Paso" min={0} max={1000} step={5} value={step} onChange={setStep}/></>}
    readouts={<Readout label="RMSE de posición" value={num(model==='clean'?frame.error_clean:frame.error_noisy,3)}/> }>
    <Legend items={[{label:'referencia',color:'var(--ink-2)',kind:'dot'},{label:'modelo',color:'var(--viz-5)',kind:'dot'}]}/>
    <svg viewBox="0 0 400 300" style={{width:'100%',display:'block'}} role="img" aria-label="Comparación de partículas de referencia y simuladas">
      <line x1="200" x2="200" y1="25" y2="275" stroke="var(--viz-grid)"/><line x1="60" x2="340" y1="150" y2="150" stroke="var(--viz-grid)"/>
      {truth.map((p,i)=>{const a=project(p),b=project(prediction[i]);return <g key={i}><line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--line-strong)" strokeDasharray="4 3"/><circle cx={a[0]} cy={a[1]} r="5" fill="var(--ink-2)"/><circle cx={b[0]} cy={b[1]} r="5" fill="var(--viz-5)"/></g>;})}
    </svg>
  </Widget>;
}
