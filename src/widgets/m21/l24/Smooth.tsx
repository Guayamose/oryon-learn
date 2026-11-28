import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';
import data from './activations.json';

/** Compara máximos de activaciones y pesos tras reescalado exacto por canal. */
export default function Smooth({ locale = 'es' }: { locale?: Locale } = {}){
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [alpha,setAlpha]=useState(0.5), a=data.channels.map((_,j)=>Math.max(...data.x.map(row=>Math.abs(row[j]))));
  const s=a.map((v,j)=>v**alpha/data.wmax[j]**(1-alpha)), x=a.map((v,j)=>v/s[j]), w=data.wmax.map((v,j)=>v*s[j]);
  const max=Math.max(...x,...w);
  const quant=(v:number[][])=>{const scale=Math.max(...v.flat().map(Math.abs))/127;return v.map(row=>row.map(z=>Math.max(-127,Math.min(127,Math.round(z/scale)))*scale));};
  const mse=(v:number[][],q:number[][])=>{const a=v.flat(),b=q.flat();return a.reduce((sum,z,i)=>sum+(z-b[i])**2,0)/a.length;};
  const measure=(alphaValue:number)=>{
    const scales=a.map((v,j)=>v**alphaValue/data.wmax[j]**(1-alphaValue));
    const X=data.x.map(row=>row.map((v,j)=>v/scales[j]));
    const W=data.weights_first_32_outputs.map(row=>row.map((v,j)=>v*scales[j]));
    const Xq=quant(X),Wq=quant(W);
    const product=(left:number[][],right:number[][])=>left.map(row=>right.map(wrow=>row.reduce((sum,v,j)=>sum+v*wrow[j],0)));
    return {x:mse(X,Xq),w:mse(W,Wq),y:mse(product(X,W),product(Xq,Wq))};
  };
  const metrics=measure(alpha), grid=Array.from({length:21},(_,i)=>({alpha:i/20,error:measure(i/20).y}));
  const best=grid.reduce((a,b)=>b.error<a.error?b:a);
  return <Widget locale={locale} hint={tr("Cambia α y observa cómo las escalas trasladan magnitud entre X y W. Los máximos son de la muestra documentada.")} onReset={()=>setAlpha(0.5)} controls={<Slider label="α" min={0} max={1} step={0.05} value={alpha} onChange={setAlpha}/>}
    readouts={<><Readout label={tr("MSE activación")} value={num(metrics.x,7)}/><Readout label={tr("MSE peso")} value={num(metrics.w,7)}/><Readout label={tr("MSE producto parcial")} value={num(metrics.y,7)} emphasis/><Readout label={tr("Mejor α en rejilla")} value={num(best.alpha,2)}/></>}>
    <div style={{padding:'1rem'}}><p>{""}{tr("Canales seleccionados, en orden de magnitud original: activación azul, peso naranja.")}{""}</p><div style={{display:'flex',alignItems:'end',height:180,gap:2}}>{x.map((v,i)=><div key={i} style={{display:'flex',alignItems:'end',flex:'1 1 0',height:'100%'}}><div style={{width:'50%',height:`${100*v/max}%`,background:'var(--viz-1)'}}/><div style={{width:'50%',height:`${100*w[i]/max}%`,background:'var(--viz-2)'}}/></div>)}</div><p style={{color:'var(--ink-2)',marginTop:'1rem'}}>{""}{tr("Errores W8A8 por tensor en el producto parcial de 16 canales y las primeras 32 salidas, con estos 32 tokens; el mejor α se busca en pasos de 0.05 sobre la misma muestra. No mide la calidad de la capa completa.")}{""}</p></div>
  </Widget>;
}
