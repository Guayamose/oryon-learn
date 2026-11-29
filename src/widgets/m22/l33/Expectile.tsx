import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useState } from 'react';
import { Widget, Slider, Readout, num, r2, useNarrow } from '@/widgets/kit';

const samples=[-2,-1,0,1,4];
function expectile(tau:number){
  let lo=Math.min(...samples),hi=Math.max(...samples);
  for(let i=0;i<80;i++){
    const mid=(lo+hi)/2;
    const derivative=samples.reduce((sum,x)=>sum+(x>=mid?tau:1-tau)*(x-mid),0);
    if(derivative>0)lo=mid;else hi=mid;
  }
  return (lo+hi)/2;
}
export default function Expectile({ locale: localeOverride }: { locale?: Locale } = {}){
  const locale = useWidgetLocale(localeOverride);
  const en = locale === 'en';
  const [tau,setTau]=useState(.5),e=expectile(tau),mean=samples.reduce((a,b)=>a+b,0)/samples.length,narrow=useNarrow();
  const x=(v:number)=>r2(40+(v+2.5)/7*520);
  return <Widget locale={locale} hint={en ? "Move τ to change the cost of underestimating versus overestimating the five observations." : "Mueve τ para cambiar el coste de subestimar frente a sobreestimar las cinco muestras."} onReset={()=>setTau(.5)}
    controls={<Slider label={en ? "Asymmetry τ" : "Asimetría τ"} value={tau} min={.05} max={.95} step={.05} onChange={setTau} />}
    readouts={<><Readout label={en ? "Expectile" : "Expectil"} value={num(e,3)} /><Readout label={en ? "Mean" : "Media"} value={num(mean,2)} /><Readout label={en ? "Observed maximum" : "Máximo observado"} value="4" /></>}>
    <svg viewBox="0 0 600 180" role="img" aria-label={`${en ? "Five observations and expectile" : "Cinco observaciones y expectil"} ${num(e,3)}`} style={{width:'100%',height:'auto'}}>
      <line x1="40" y1="100" x2="560" y2="100" stroke="var(--ink-2)" />
      {samples.map((s,i)=><g key={i}><circle cx={x(s)} cy="100" r="7" fill="var(--viz-1)" /><text x={x(s)} y="135" textAnchor="middle" fontSize={narrow?23:15} fill="var(--ink-2)">{s}</text></g>)}
      <line x1={x(e)} x2={x(e)} y1="30" y2="90" stroke="var(--viz-8)" strokeWidth="3" /><text x={x(e)} y="24" textAnchor="middle" fontSize={narrow?22:14} fill="var(--ink)">{en ? "expectile" : "expectil"}</text>
    </svg>
    <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "The data are fixed. The line minimizes asymmetric squared loss without searching for a new action." : "Los datos son fijos. La línea se calcula minimizando la pérdida cuadrática asimétrica, no buscando una acción nueva."}</p>
  </Widget>;
}
