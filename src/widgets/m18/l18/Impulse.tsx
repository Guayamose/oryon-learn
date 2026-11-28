import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, useWidth, r2, num } from '@/widgets/kit';

/** Respuesta de un par conjugado continuo discretizado por ZOH. */
export default function Impulse({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (spanish: string, english: string) => en ? english : spanish;

  const [a,setA]=useState(-0.5),[omega,setOmega]=useState(2),[delta,setDelta]=useState(.5);
  const [ref,w]=useWidth<HTMLDivElement>(300);
  const rho=Math.exp(a*delta),theta=omega*delta;
  const denom=a*a+omega*omega;
  const er=rho*Math.cos(theta)-1,ei=rho*Math.sin(theta);
  const br=denom===0?delta:(er*a+ei*omega)/denom;
  const bi=denom===0?0:(ei*a-er*omega)/denom;
  const y=Array.from({length:32},(_,i)=>2*Math.pow(rho,i)*(br*Math.cos(i*theta)-bi*Math.sin(i*theta)));
  const max=Math.max(...y.map(Math.abs),1e-6), left=42,right=Math.max(150,w-14),mid=93,scale=65/max;
  const X=(i:number)=>r2(left+(right-left)*i/31),Y=(v:number)=>r2(mid-v*scale);
  return <Widget locale={locale} hint={tr("Un par λ = a ± iω con B = C = 1; el modo conjugado se suma explícitamente. Si ω = 0 quedan dos modos reales iguales.","A pair λ = a ± iω with B = C = 1; the conjugate mode is added explicitly. If ω = 0, two equal real modes remain.")} onReset={()=>{setA(-.5);setOmega(2);setDelta(.5);}}
    controls={<><Slider label={tr("Parte real a","Real part a")} min={-2} max={.5} step={.1} value={a} onChange={setA} /><Slider label={tr("Frecuencia ω","Frequency ω")} min={0} max={8} step={.5} value={omega} onChange={setOmega} /><Slider label={tr("Paso Δ","Step Δ")} min={.1} max={1} step={.1} value={delta} onChange={setDelta} /></>}
    readouts={<><Readout label={tr("Módulo de Ā","Magnitude of Ā")} value={num(rho,3)} emphasis /><Readout label={tr("Comportamiento","Behavior")} value={rho<1?tr("decae","decays"):rho>1?tr("crece","grows"):'marginal'} /><Readout label={tr("Primer valor del kernel","First kernel value")} value={num(y[0],3)} /></>}>
    <div ref={ref} style={{width:'100%'}}><svg width={w} height={180} role="img" aria-label={tr("Respuesta al impulso de dos polos conjugados","Impulse response of two conjugate poles")}>
      <line x1={left} x2={right} y1={mid} y2={mid} stroke="var(--viz-axis)" />
      <polyline points={y.map((v,i)=>`${X(i)},${Y(v)}`).join(' ')} fill="none" stroke="var(--viz-1)" strokeWidth="2" />
      <text x={left-5} y="22" textAnchor="end" fill="var(--ink-2)" fontSize="10">{num(max,2)}</text><text x={left-5} y="164" textAnchor="end" fill="var(--ink-2)" fontSize="10">-{num(max,2)}</text>
      <text x={left} y="177" fill="var(--ink-2)" fontSize="10">0</text><text x={right} y="177" textAnchor="end" fill="var(--ink-2)" fontSize="10">{tr("31 pasos","31 steps")}</text>
    </svg><svg width={w} height={152} role="img" aria-label={tr("Polos discretos conjugados y disco unidad en el plano complejo","Conjugate discrete poles and unit disk in the complex plane")}>
      <line x1={w/2-65} x2={w/2+65} y1="70" y2="70" stroke="var(--viz-axis)" />
      <line x1={w/2} x2={w/2} y1="5" y2="135" stroke="var(--viz-axis)" />
      <circle cx={w/2} cy="70" r="36" fill="none" stroke="var(--viz-5)" strokeWidth="1.5" strokeDasharray="4 3" />
      <circle cx={r2(w/2+36*rho*Math.cos(theta))} cy={r2(70-36*rho*Math.sin(theta))} r="4" fill="var(--viz-2)" />
      <circle cx={r2(w/2+36*rho*Math.cos(theta))} cy={r2(70+36*rho*Math.sin(theta))} r="4" fill="var(--viz-1)" />
      <text x={w/2+60} y="85" fill="var(--ink-2)" fontSize="10">Re</text>
      <text x={w/2+5} y="14" fill="var(--ink-2)" fontSize="10">Im</text>
      <text x={w/2+40} y="55" fill="var(--ink-2)" fontSize="10">|z|=1</text>
    </svg></div>
  </Widget>;
}
