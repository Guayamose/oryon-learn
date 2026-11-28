import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

/** Barrido OBS en cuatro columnas con curvatura equicorrelacionada y rejilla entera. */
export default function Compensation({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [rho,setRho]=useState(0.6),[step,setStep]=useState(0);
  const original=[0.4,0.6,-0.4,-0.6], n=original.length;
  const inverse=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>(i===j?1/(1-rho):0)-rho/((1-rho)*(1+(n-1)*rho))));
  let inv=inverse, w=[...original]; const states=[[...w]];
  for(let i=0;i<n;i++){
    const error=w[i]-Math.round(w[i]);
    for(let j=i;j<n;j++)w[j]-=error*inv[j-i][0]/inv[0][0];
    const diag=inv[0][0];
    inv=inv.slice(1).map((row,j)=>row.slice(1).map((v,k)=>v-inv[j+1][0]*inv[0][k+1]/diag));
    states.push([...w]);
  }
  const loss=(v:number[])=>{const delta=v.map((x,i)=>x-original[i]);return (1-rho)*delta.reduce((a,x)=>a+x*x,0)+rho*delta.reduce((a,x)=>a+x,0)**2;};
  const errors=states.map(loss), naive=loss(original.map(Math.round)), ymax=Math.max(naive,...errors,0.01)*1.1;
  const points=errors.map((v,i)=>`${30+i*85},${140-110*v/ymax}`).join(' ');
  return <Widget locale={locale} hint={tr("Mueve la correlación y avanza las columnas; el error se mide con la misma curvatura en todos los pasos.")} onReset={()=>{setRho(0.6);setStep(0);}}
    controls={<><Slider label={tr("Correlación de entradas")} min={-0.3} max={0.9} step={0.1} value={rho} onChange={setRho}/><Slider label={en ? "Fixed columns" : "Columnas fijadas"} min={0} max={4} step={1} value={step} onChange={setStep}/></>}
    readouts={<><Readout label={tr("Error actual")} value={num(errors[step],4)} emphasis/><Readout label={tr("Redondeo ingenuo final")} value={num(naive,4)}/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Pesos actuales:")}{" "}{states[step].map(v=>num(v,2)).join(' · ')}{""}{tr(". La rejilla es entera y las primeras")}{" "}{step} {" "}{tr("columnas están fijadas.")}{""}</p>
      <svg viewBox="0 0 400 165" role="img" aria-label={tr("Error de reconstrucción tras cada columna frente al redondeo ingenuo")} style={{width:'100%',maxWidth:520}}>
        <line x1="30" y1="140" x2="370" y2="140" stroke="var(--ink-2)"/><line x1="30" y1={140-110*naive/ymax} x2="370" y2={140-110*naive/ymax} stroke="var(--viz-2)" strokeDasharray="5 4"/>
        <polyline points={points} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>{errors.map((v,i)=><circle key={i} cx={30+i*85} cy={140-110*v/ymax} r={i===step?5:3} fill="var(--viz-1)"/>)}
        {[0,1,2,3,4].map(i=><text key={i} x={30+i*85} y="158" textAnchor="middle" fill="var(--ink)" fontSize="12">{i}</text>)}
      </svg><p style={{color:'var(--ink-2)'}}>{""}{tr("Azul: error tras cada fijación; naranja discontinua: redondeo independiente final. El eje horizontal cuenta columnas. La compensación minimiza cada paso restringido, sin garantizar una mejora final universal.")}{""}</p></div>
  </Widget>;
}
