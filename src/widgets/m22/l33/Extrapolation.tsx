import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Segmented, Slider, Readout, num, r2, useNarrow } from '@/widgets/kit';

type Mode='sin'|'conservador'|'restringido';
const actions=Array.from({length:101},(_,i)=>-1+i*.02);
const baseline=actions.map(a=>-((a-.05)**2)+1.6*Math.exp(-(((a-.8)/.15)**2)));
const inside=(a:number)=>a>=-.5&&a<=.2;
function solve(alpha:number){
  const b=actions.map(a=>inside(a)?1:0),count=b.reduce<number>((a,v)=>a+v,0),q=[...baseline];
  // Mínimo de 1/2 ||Q-Q0||² + α(logsumexp(Q) - E_b Q).
  for(let k=0;k<450;k++){
    const max=Math.max(...q),z=q.map(v=>Math.exp(v-max)),sum=z.reduce((a,v)=>a+v,0);
    for(let i=0;i<q.length;i++)q[i]-=.2*(q[i]-baseline[i]+alpha*(z[i]/sum-b[i]/count));
  }
  return q;
}
export default function Extrapolation({ locale: localeOverride }: { locale?: Locale } = {}){
  const locale = useWidgetLocale(localeOverride);
  const en = locale === 'en';
  const [mode,setMode]=useState<Mode>('sin'),[alpha,setAlpha]=useState(60),narrow=useNarrow();
  const q=useMemo(()=>mode==='conservador'?solve(alpha):baseline,[mode,alpha]);
  const candidates=actions.map((a,i)=>mode==='restringido'&&!inside(a)?-Infinity:q[i]);
  const selected=candidates.indexOf(Math.max(...candidates));
  const x=(a:number)=>r2(30+(a+1)*270), y=(v:number)=>r2(170-v*72);
  const path=q.map((v,i)=>`${i?'L':'M'}${x(actions[i])},${y(v)}`).join(' ');
  return <Widget locale={locale} hint={en ? "Choose a correction and compare the maximum with the region covered by data." : "Elige una corrección y compara el máximo con la región cubierta por datos."} onReset={()=>{setMode('sin');setAlpha(60);}}
    controls={<><Segmented label={en ? "Treatment" : "Tratamiento"} value={mode} onChange={setMode} options={[{value:'sin',label:en?'Unrestricted':'Sin restricción'},{value:'conservador',label:en?'Conservative':'Conservador'},{value:'restringido',label:en?'Restrict actions':'Restringir acción'}]} /><Slider label={en ? "Conservative strength" : "Intensidad conservadora"} value={alpha} min={0} max={100} step={1} onChange={setAlpha} /></>}
    readouts={<><Readout label={en ? "Selected action" : "Acción elegida"} value={num(actions[selected],2)} /><Readout label={en ? "Estimated value" : "Valor estimado"} value={num(q[selected],2)} /><Readout label={en ? "Within data region" : "En zona de datos"} value={inside(actions[selected])?(en?'yes':'sí'):'no'} /></>}>
    <svg viewBox="0 0 600 280" role="img" aria-label={`${en ? "Selected action" : "Acción elegida"} ${num(actions[selected],2)}`} style={{width:'100%',height:'auto'}}>
      <rect x={x(-.5)} y="20" width={x(.2)-x(-.5)} height="210" fill="var(--brand-soft)" /><line x1="30" y1={y(0)} x2="570" y2={y(0)} stroke="var(--line)" />
      <path d={path} fill="none" stroke="var(--viz-1)" strokeWidth="3" /><circle cx={x(actions[selected])} cy={y(q[selected])} r="6" fill="var(--viz-8)" />
      <text x="30" y="255" fontSize={narrow?22:14} fill="var(--ink-2)">−1</text><text x="550" y="255" fontSize={narrow?22:14} fill="var(--ink-2)">1</text><text x={x(-.5)} y="245" fontSize={narrow?22:13} fill="var(--ink-2)">{en ? "data" : "datos"}</text>
    </svg>
    <p style={{padding:'0 .7rem .4rem',fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "The initial curve is synthetic. Conservative mode numerically minimizes a discrete fitting objective with log-sum-exp; this is not full CQL training." : "La curva inicial es sintética. El modo conservador minimiza numéricamente un objetivo discreto de ajuste más log-sum-exp; no es un entrenamiento CQL completo."}</p>
  </Widget>;
}
