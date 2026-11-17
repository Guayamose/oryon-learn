import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

const input=[1,0,-1,2,0,1,-2,0];
const a=.8,b=.2;

/** Recurrencia escalar y convolución causal para la misma entrada. */
export default function Duality() {
  const [step,setStep]=useState(0);
  let state=0;
  const rec=input.map(u=>{state=a*state+b*u;return state;});
  const conv=input.map((_,t)=>input.slice(0,t+1).reduce((sum,u,j)=>sum+b*Math.pow(a,t-j)*u,0));
  const error=Math.max(...rec.map((v,i)=>Math.abs(v-conv[i])));
  const n=step+1, reductionLevels=Math.ceil(Math.log2(n));
  return <Widget hint="Estado inicial cero, Ā = 0.8, B̄ = 0.2, C = 1 y D = 0. Modelo ideal: productos y sumas unitarios, kernel construido, suficientes procesadores y productos B̄u precalculados para la recurrencia. No mide tiempos ni incluye construir el kernel." onReset={()=>setStep(0)}
    controls={<Slider label="Paso t" min={0} max={7} step={1} value={step} onChange={setStep} />}
    readouts={<><Readout label="Entrada u[t]" value={String(input[step])} /><Readout label="Recurrencia" value={num(rec[step],5)} emphasis /><Readout label="Convolución" value={num(conv[step],5)} /><Readout label="Error máximo" value={error.toExponential(2)} /><Readout label="Etapas aritméticas recurrentes" value={`${2*n} (${n} actualizaciones)`} /><Readout label="Etapas paralelas de convolución" value={`${1+reductionLevels} (1 producto + ${reductionLevels} suma)`} /></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:6}}>{input.map((u,i)=><div key={i} style={{padding:8,border:'1px solid var(--line-strong)',borderRadius:6,background:i===step?'var(--accent-soft)':'transparent'}}><strong>t={i}</strong><br />u={u}<br />y={num(rec[i],3)}</div>)}</div>
  </Widget>;
}
