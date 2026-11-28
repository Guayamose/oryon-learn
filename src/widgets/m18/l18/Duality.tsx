import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

const input=[1,0,-1,2,0,1,-2,0];
const a=.8,b=.2;

/** Recurrencia escalar y convolución causal para la misma entrada. */
export default function Duality({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

  const [step,setStep]=useState(0);
  let state=0;
  const rec=input.map(u=>{state=a*state+b*u;return state;});
  const conv=input.map((_,t)=>input.slice(0,t+1).reduce((sum,u,j)=>sum+b*Math.pow(a,t-j)*u,0));
  const error=Math.max(...rec.map((v,i)=>Math.abs(v-conv[i])));
  const n=step+1, reductionLevels=Math.ceil(Math.log2(n));
  return <Widget locale={locale} hint={tr("Estado inicial cero, Ā = 0.8, B̄ = 0.2, C = 1 y D = 0. Modelo ideal: productos y sumas unitarios, kernel construido, suficientes procesadores y productos B̄u precalculados para la recurrencia. No mide tiempos ni incluye construir el kernel.","Zero initial state, Ā = 0.8, B̄ = 0.2, C = 1 and D = 0. Ideal model: unit-cost products and sums, prebuilt kernel, enough processors and precomputed B̄u products for the recurrence. It does not measure time or include kernel construction.")} onReset={()=>setStep(0)}
    controls={<Slider label={tr("Paso t","Step t")} min={0} max={7} step={1} value={step} onChange={setStep} />}
    readouts={<><Readout label={tr("Entrada u[t]","Input u[t]")} value={String(input[step])} /><Readout label={tr("Recurrencia","Recurrence")} value={num(rec[step],5)} emphasis /><Readout label={tr("Convolución","Convolution")} value={num(conv[step],5)} /><Readout label={tr("Error máximo","Maximum error")} value={error.toExponential(2)} /><Readout label={tr("Etapas aritméticas recurrentes","Recurrent arithmetic stages")} value={`${2*n} (${n}${tr(" actualizaciones)"," updates)")}`} /><Readout label={tr("Etapas paralelas de convolución","Parallel convolution stages")} value={`${1+reductionLevels}${tr(" (1 producto + "," (1 product + ")}${reductionLevels}${tr(" suma)"," sum)")}`} /></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:6}}>{input.map((u,i)=><div key={i} style={{padding:8,border:'1px solid var(--line-strong)',borderRadius:6,background:i===step?'var(--accent-soft)':'transparent'}}><strong>t={i}</strong><br />u={u}<br />y={num(rec[i],3)}</div>)}</div>
  </Widget>;
}
