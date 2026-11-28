import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Readout,num,r2} from '@/widgets/kit';
/** Región de pruebas binarias necesaria para las dos direcciones de (ε,δ)-DP. */
export default function TestingRegion({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
 const [eps,setEps]=useState(1),[delta,setDelta]=useState(.01),[f,setF]=useState(.1);
 const e=Math.exp(eps);
 const bounds=(x:number)=>({lo:Math.max(0,(x-delta)/e,1-e*(1-x)-delta),hi:Math.min(1,e*x+delta,1-(1-x-delta)/e)});
 const range=bounds(f),xs=Array.from({length:101},(_,i)=>i/100);
 const toyFpr=.001,toyTpr=.051;
 const toyLower=toyTpr>delta?Math.max(0,Math.log((toyTpr-delta)/toyFpr)):null;
 const path=(v:number[])=>v.map((y,i)=>`${i===0?'M':'L'} ${r2(20+i*2.6)} ${r2(130-y*110)}`).join(' ');
 return <Widget locale={locale} layout="bottom" hint={en ? "This region shows the necessary DP constraints for a binary test." : "Esta región expresa restricciones necesarias de DP para un test binario, no una ROC medida."} onReset={()=>{setEps(1);setDelta(.01);setF(.1);}}
  controls={<><Slider label="ε" value={eps} min={0} max={3} step={.1} onChange={setEps}/><Slider label="δ" value={delta} min={0} max={.1} step={.01} onChange={setDelta}/><Slider label="FPR" value={f} min={0} max={1} step={.01} onChange={setF}/></>}
  readouts={<><Readout label={en ? "Minimum compatible TPR" : "TPR mínima compatible"} value={num(range.lo,3)}/><Readout label={en ? "Maximum compatible TPR" : "TPR máxima compatible"} value={num(range.hi,3)}/><Readout label={en ? "ε bound for this point if the rates were exact" : "Cota de ε del punto, si las tasas fueran exactas"} value={toyLower===null?(en ? "no positive bound" : 'sin cota positiva'):num(toyLower,3)}/></>}>
  <div style={{padding:'1rem',display:'grid',gap:'0.5rem'}}><div>{en ? "The horizontal axis is FPR and the vertical axis is TPR, both from 0 to 1. The lines bound the inequalities in both directions of adjacency and their complements." : "En horizontal FPR y en vertical TPR, de 0 a 1. Las líneas delimitan las desigualdades para ambos sentidos de vecindad y sus complementos."}</div>
   <svg viewBox="0 0 300 150" role="img" aria-label={en ? "Region allowed by differential privacy inequalities" : "Región permitida por desigualdades de privacidad diferencial"} style={{width:'100%',maxWidth:'38rem'}}><line x1="20" y1="130" x2="280" y2="130" stroke="var(--ink-2)"/><line x1="20" y1="20" x2="20" y2="130" stroke="var(--ink-2)"/><path d={path(xs.map(x=>bounds(x).hi))} fill="none" stroke="var(--viz-1)" strokeWidth="2"/><path d={path(xs.map(x=>bounds(x).lo))} fill="none" stroke="var(--viz-2)" strokeWidth="2"/><line x1={r2(20+260*f)} x2={r2(20+260*f)} y1="20" y2="130" stroke="var(--ink-2)" strokeDasharray="4 4"/><circle cx={r2(20+260*toyFpr)} cy={r2(130-110*toyTpr)} r="3.5" fill="var(--viz-5)"/></svg>
   <div style={{color:'var(--ink-2)'}}>{en ? "Blue marks the upper bound and orange marks the lower bound. The magenta point uses FPR 0.001 and TPR 0.051 from the earlier toy example. Its bound treats finite-sample rates as exact population rates. Establishing a real violation requires accounting for uncertainty and selection." : "Azul: límite superior; naranja: inferior. El punto magenta usa FPR 0,001 y TPR 0,051 del juguete de la lección anterior. Su cota trata esas tasas finitas como si fueran poblacionales exactas: no prueba una violación real sin incertidumbre y control de selección."}</div>
  </div>
 </Widget>;
}
