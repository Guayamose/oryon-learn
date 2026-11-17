import { useState } from 'react';
import { Widget, Slider, Readout, Callout, num } from '@/widgets/kit';
export default function ZeroOneVariance(){
  const [eta,setEta]=useState(.8), [q,setQ]=useState(.3);
  const main=q>=.5?1:0, bayes=eta>=.5?1:0, noise=Math.min(eta,1-eta), variance=Math.min(q,1-q), bias=Number(main!==bayes);
  const risk=eta*(1-q)+(1-eta)*q;
  return <Widget onReset={()=>{setEta(.8);setQ(.3);}} hint="q es la proporción de muestras de entrenamiento en las que se predice 1. En el empate elegimos 1."
    controls={<><Slider label="Probabilidad η de etiqueta 1" min={0} max={1} step={.05} value={eta} onChange={setEta} format={v=>num(v,2)}/><Slider label="Probabilidad q de predecir 1" min={0} max={1} step={.05} value={q} onChange={setQ} format={v=>num(v,2)}/></>}
    readouts={<><Readout label="Predicción principal / Bayes" value={`${main} / ${bayes}`}/><Readout label="Ruido N" value={num(noise,2)}/><Readout label="Sesgo B (desacuerdo)" value={String(bias)}/><Readout label="Varianza V (desacuerdo)" value={num(variance,2)}/><Readout label="Error esperado" value={num(risk,3)} emphasis/></>}>
    <div style={{maxWidth:500,padding:'12px 0'}}><div style={{display:'flex',height:48,borderRadius:6,overflow:'hidden'}}><div style={{width:`${100*(1-q)}%`,background:'var(--viz-1)'}}/><div style={{width:`${100*q}%`,background:'var(--viz-2)'}}/></div><p>Predice 0: {num(1-q,2)}; predice 1: {num(q,2)}</p><Callout tone="info">{bias?'La predicción principal discrepa de Bayes: aumentar la variación hacia Bayes puede reducir el error.':'La predicción principal coincide con Bayes: alejar predicciones de ella aumenta o conserva el error.'}</Callout></div>
  </Widget>;
}
