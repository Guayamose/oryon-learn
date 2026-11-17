import { useMemo, useState } from 'react';
import { Widget, Slider, Readout, Player, useStepper, rng, num } from '@/widgets/kit';
const bits=(x:number)=>x.toString(2).replace(/0/g,'').length;
export default function BadHypotheses(){
  const [eps,setEps]=useState(.3), stepper=useStepper(25,{interval:350}), n=stepper.step;
  const observed=useMemo(()=>{const g=rng(1505);let mask=0;for(let j=0;j<n;j++)mask|=1<<Math.floor(6*g.uniform());return mask;},[n]);
  const failure=useMemo(()=>{const g=rng(2505);let fail=0;for(let r=0;r<500;r++){let seen=0;for(let j=0;j<n;j++)seen|=1<<Math.floor(6*g.uniform());if(bits((~seen)&63)/6>eps)fail++;}return fail/500;},[n,eps]);
  const active=Array.from({length:64},(_,m)=>({bad:bits(m)/6>eps,alive:(m&observed)===0}));
  const bad=active.filter(a=>a.bad&&a.alive).length, bound=Math.min(1,64*(1-eps)**n);
  return <Widget onReset={()=>{setEps(.3);stepper.reset();}} hint="Cada celda es un etiquetado de seis puntos equiprobables. Se eliminan al contradecir una etiqueta observada."
    controls={<><Player stepper={stepper} label={s=>`${s} ejemplos`}/><Slider label="Umbral ε" min={.1} max={.8} step={.05} value={eps} onChange={setEps} format={v=>num(v,2)}/></>}
    readouts={<><Readout label="Malas aún compatibles" value={String(bad)}/><Readout label="Fallo en 500 muestras" value={num(failure,3)}/><Readout label="Cota de unión" value={num(bound,3)} emphasis/></>}>
    <div role="img" aria-label="64 hipótesis: malas compatibles en rojo, buenas compatibles en azul, eliminadas en gris" style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',gap:5,maxWidth:480}}>{active.map((a,i)=><div key={i} style={{aspectRatio:'1',borderRadius:3,background:a.alive?(a.bad?'var(--viz-8)':'var(--viz-1)'):'var(--viz-grid)',opacity:a.alive?1:.5}}/>)}</div><p style={{fontSize:13,color:'var(--ink-2)'}}>Rojo: mala y compatible; azul: buena y compatible; gris: eliminada.</p>
  </Widget>;
}
