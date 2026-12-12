import type { Locale } from '@/lib/i18n';
import { useWidgetLocale } from '@/widgets/kit/locale';
import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Player, useStepper, rng, num } from '@/widgets/kit';
const bits=(x:number)=>x.toString(2).replace(/0/g,'').length;
export default function BadHypotheses({ locale }: { locale?: Locale } = {}){
  const en = useWidgetLocale(locale) === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;
  const [eps,setEps]=useState(.3), stepper=useStepper(25,{interval:350}), n=stepper.step;
  const observed=useMemo(()=>{const g=rng(1505);let mask=0;for(let j=0;j<n;j++)mask|=1<<Math.floor(6*g.uniform());return mask;},[n]);
  const failure=useMemo(()=>{const g=rng(2505);let fail=0;for(let r=0;r<500;r++){let seen=0;for(let j=0;j<n;j++)seen|=1<<Math.floor(6*g.uniform());if(bits((~seen)&63)/6>eps)fail++;}return fail/500;},[n,eps]);
  const active=Array.from({length:64},(_,m)=>({bad:bits(m)/6>eps,alive:(m&observed)===0}));
  const bad=active.filter(a=>a.bad&&a.alive).length, bound=Math.min(1,64*(1-eps)**n);
  return <Widget locale={locale} onReset={()=>{setEps(.3);stepper.reset();}} hint={tr("Cada celda es un etiquetado de seis puntos equiprobables. Se eliminan al contradecir una etiqueta observada.", "Each cell is a labeling of six equally likely points. It is eliminated if it contradicts an observed label.")}
    controls={<><Player locale={locale} stepper={stepper} label={s=>`${s} ${tr('ejemplos', 'examples')}`}/><Slider label={tr("Umbral ε", "Threshold ε")} min={.1} max={.8} step={.05} value={eps} onChange={setEps} format={v=>num(v,2)}/></>}
    readouts={<><Readout label={tr("Malas aún compatibles", "Bad and still consistent")} value={String(bad)}/><Readout label={tr("Fallo en 500 muestras", "Failure in 500 samples")} value={num(failure,3)}/><Readout label={tr("Cota de unión", "Union bound")} value={num(bound,3)} emphasis/></>}>
    <div role="img" aria-label={tr("64 hipótesis: signos indican malas compatibles, buenas compatibles y eliminadas", "64 hypotheses: symbols indicate consistent bad, consistent good and eliminated hypotheses")} style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',gap:5,maxWidth:480}}>{active.map((a,i)=><div key={i} style={{aspectRatio:'1',borderRadius:3,background:a.alive?(a.bad?'var(--viz-8)':'var(--viz-1)'):'var(--viz-grid)',color:a.alive?'var(--ink-inverse)':'var(--ink)',display:'grid',placeItems:'center',fontWeight:700}}>{a.alive?(a.bad?'!':'✓'):'×'}</div>)}</div><p style={{fontSize:13,color:'var(--ink-2)'}}>{tr("!: mala y compatible; ✓: buena y compatible; ×: eliminada.", "!: bad and consistent; ✓: good and consistent; ×: eliminated.")}</p>
  </Widget>;
}
