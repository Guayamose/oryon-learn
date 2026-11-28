import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, LineChart, num } from '@/widgets/kit';
import measured from './measured.json';

/** Compara la aceleración ideal para distintos tamaños de bloque y costes. */
export default function Speedup({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [alpha,setAlpha]=useState(0.8), [cost,setCost]=useState(0.05);
  const value=(k:number) => Array.from({length:k+1},(_,i)=>alpha**i).reduce((a,b)=>a+b,0)/(1+k*cost);
  const points: [number, number][]=Array.from({length:16},(_,i)=>[i+1,value(i+1)]);
  const best=points.reduce((a,b)=>a[1]>=b[1]?a:b);
  const rates=measured.observations.map(r=>({k:r.k,alpha:r.accepted/r.tested,label:`T ${r.temperature}, k ${r.k}`}));
  const speed=(a:number,k:number)=>Array.from({length:k+1},(_,i)=>a**i).reduce((x,y)=>x+y,0)/(1+k*cost);
  return <Widget locale={locale} hint={tr("Aumenta el coste o reduce la aceptación: el bloque óptimo se acorta. El modelo de costes es idealizado.")} onReset={()=>{setAlpha(0.8);setCost(0.05);}}
    controls={<><Slider label={tr("Aceptación constante")} value={alpha} min={0} max={1} step={0.05} onChange={setAlpha}/><Slider label={tr("Coste relativo por token del borrador")} value={cost} min={0} max={0.5} step={0.01} onChange={setCost}/></>}
    readouts={<><Readout label={tr("Mejor k entre 1 y 16")} value={String(best[0])}/><Readout label={tr("Aceleración ideal")} value={`${num(best[1],2)}×`} emphasis/></>}>
    <LineChart series={[{name:tr("Aceleración ideal"),points,color:'var(--viz-1)'}]} x={{label:tr("Tokens propuestos k"),domain:[1,16]}} y={{label:tr("Aceleración"),domain:[0,Math.max(1, best[1]*1.1)]}} height={270}/>
    <div style={{padding:'0.75rem',overflowX:'auto'}}><p>{""}{tr("Mapa ideal: columnas k de 1 a 8; filas de aceptación 1.0 a 0.0. Más intensidad indica mayor aceleración. El contorno marca el mejor k de cada fila entre 1 y 8.")}{""}</p>
      <div style={{display:'grid',gridTemplateColumns:'3rem repeat(8,minmax(1.8rem,1fr))',gap:2,minWidth:'20rem'}}>
        <div>α / k</div>{Array.from({length:8},(_,i)=><div key={`h${i}`} style={{textAlign:'center'}}>{i+1}</div>)}
        {Array.from({length:11},(_,row)=>{const a=(10-row)/10;const vals=Array.from({length:8},(_,i)=>speed(a,i+1));const opt=vals.indexOf(Math.max(...vals));return [<div key={`r${row}`}>{num(a,1)}</div>,...vals.map((v,i)=>{const labels=rates.filter(r=>r.k===i+1&&Math.round(r.alpha*10)===10-row).map(r=>r.label).join(', ');return <div key={`${row}-${i}`} title={`${num(v,2)}×${labels?`${en ? "; measured " : "; medición "}${labels}`:''}`} style={{textAlign:'center',background:`color-mix(in srgb, var(--viz-1) ${Math.min(35,v/9*35)}%, var(--surface))`,outline:i===opt?'1px solid var(--ink)':'none',color:'var(--ink)',fontSize:'var(--text-xs)',padding:'0.2rem 0'}}>{num(v,1)}{labels?'•':''}</div>;})];})}
      </div><p style={{color:'var(--ink-2)'}}>{""}{tr("Puntos: aceptación medida en una ejecución corta con SmolLM2 1.7B / 135M, situada en la fila más cercana. No representan una aceleración medida.")}{""}</p>
    </div>
  </Widget>;
}
