import {useMemo,useState} from 'react';
import {Widget,Slider,Readout,num,rng,r2} from '@/widgets/kit';

function exact(n:number,budget:number,p:number,d:number,r:number){
  let state=Array(n+1).fill(0);state[0]=1;
  for(let t=0;t<budget;t++){
    const next=Array(n+1).fill(0);next[n]=state[n];
    for(let i=0;i<n;i++){next[i+1]+=state[i]*p;next[i]+=state[i]*(1-p)*d*r;}
    state=next;
  }
  return state[n];
}
function monte(n:number,budget:number,p:number,d:number,r:number){
  let success=0;const rnd=rng(1627).uniform;
  for(let j=0;j<2000;j++){
    let progress=0;
    for(let t=0;t<budget&&progress<n;t++){
      if(rnd()<p)progress++;
      else if(rnd()>=d*r)break;
    }
    if(progress===n)success++;
  }
  return success/2000;
}
export default function ErrorRecovery({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [p,setP]=useState(.95),[d,setD]=useState(.7),[r,setR]=useState(.6),[n,setN]=useState(20),[extra,setExtra]=useState(10);
  const result=useMemo(()=>({analytical:exact(n,n+extra,p,d,r),simulation:monte(n,n+extra,p,d,r),
    curve:Array.from({length:41},(_,i)=>exact(n,n+i,p,d,r))}),[n,extra,p,d,r]);
  return <Widget locale={locale} layout="bottom" hint={en ? "Hypothetical model: each attempt succeeds with p; failure is detected and recovered with probabilities d and r. An unrecovered failure ends the task; recovery consumes a step without progress. Simulation uses 2,000 trajectories with a fixed seed." : "Modelo hipotético: cada intento acierta con p; si falla, se detecta y recupera con probabilidades d y r. Un fallo no recuperado termina la tarea; un fallo recuperado consume un paso sin avanzar. Simulación con 2000 trayectorias y semilla fija."} onReset={()=>{setP(.95);setD(.7);setR(.6);setN(20);setExtra(10);}}
    controls={<><Slider label={en ? "Success per attempt" : "Acierto por intento"} min={.5} max={1} step={.01} value={p} onChange={setP}/><Slider label={en ? "Error detection" : "Detección del error"} min={0} max={1} step={.05} value={d} onChange={setD}/><Slider label={en ? "Recovery if detected" : "Recuperación si se detecta"} min={0} max={1} step={.05} value={r} onChange={setR}/><Slider label={en ? "Required advances" : "Avances necesarios"} min={1} max={40} step={1} value={n} onChange={setN}/><Slider label={en ? "Additional steps" : "Pasos adicionales"} min={0} max={40} step={1} value={extra} onChange={setExtra}/></>}
    readouts={<><Readout label={en ? "Exact success" : "Éxito exacto"} value={num(result.analytical,3)}/><Readout label={en ? "Simulated success" : "Éxito simulado"} value={num(result.simulation,3)}/><Readout label={en ? "Total budget" : "Presupuesto total"} value={String(n+extra)}/></>}>
    <div style={{padding:'1rem',color:'var(--ink)'}}><p>{en ? "Task completion probability by additional steps" : "Probabilidad de completar la tarea según pasos adicionales"}</p><svg viewBox="0 0 340 200" role="img" aria-label={en ? "Success probability versus additional steps" : "Probabilidad de éxito frente a pasos adicionales"} style={{display:'block',width:'100%',maxWidth:700,margin:'auto'}}>
      {[0,.5,1].map(v=><g key={v}><line x1="42" x2="320" y1={150-120*v} y2={150-120*v} stroke="var(--axis)"/><text x="34" y={154-120*v} textAnchor="end" fill="var(--ink)" fontSize="11">{v}</text></g>)}
      <polyline points={result.curve.map((v,i)=>`${r2(42+278*i/40)},${r2(150-120*v)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2"/>
      <circle cx={r2(42+278*extra/40)} cy={r2(150-120*result.analytical)} r="5" fill="var(--viz-3)" stroke="var(--viz-surface)" strokeWidth="2"/>
      <text x="42" y="169" fill="var(--ink)" fontSize="11">0</text><text x="320" y="169" textAnchor="end" fill="var(--ink)" fontSize="11">40</text><text x="181" y="190" textAnchor="middle" fill="var(--ink)" fontSize="12">{en ? "Additional steps" : "Pasos adicionales"}</text>
    </svg></div>
  </Widget>;
}
