import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout, Button, rng, pct } from '@/widgets/kit';

/** Acopla una propuesta categórica y su corrección residual; la muestra usa una semilla fija. */
export default function Acceptance({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [a, setA] = useState(0.7);
  const [seed, setSeed] = useState(1);
  const p = [0.6, 0.3, 0.1], q = [a, (1-a)*0.75, (1-a)*0.25];
  const overlap = p.map((v, i) => Math.min(v, q[i]));
  const alpha = overlap.reduce((x, y) => x+y, 0);
  const random = rng(seed), counts = [0, 0, 0];
  function draw(prob: number[], source=random) { const u = source.uniform(); let s = 0; for (let i=0; i<prob.length; i++) { s += prob[i]; if (u < s) return i; } return prob.length-1; }
  for (let n=0; n<1000; n++) {
    const x = draw(q);
    if (random.uniform() < Math.min(1, p[x]/q[x])) counts[x]++;
    else { const residual = p.map((v,i) => Math.max(0,v-q[i])/(1-alpha)); counts[draw(residual)]++; }
  }
  const trace=rng(seed+9000), candidate=draw(q,trace), chance=Math.min(1,p[candidate]/q[candidate]);
  const accepted=trace.uniform()<chance;
  const corrected=accepted?candidate:draw(p.map((v,i)=>Math.max(0,v-q[i])/(1-alpha)),trace);
  return <Widget locale={locale} hint={tr("Cambia la masa del primer token en el borrador. La zona común es la aceptación; repite la muestra y compara con p.")} onReset={() => {setA(0.7); setSeed(1);}}
    controls={<><Slider label={tr("q del primer token")} min={0.05} max={0.95} step={0.05} value={a} onChange={setA}/><Button onClick={() => setSeed(seed+1)}>{""}{tr("Nueva muestra")}{""}</Button></>}
    readouts={<><Readout label={tr("Propuesta / salida")} value={`${candidate+1} / ${corrected+1}`}/><Readout label={tr("Probabilidad de aceptar propuesta")} value={pct(chance)}/><Readout label={tr("Decisión")} value={accepted?tr("Aceptada"):tr("Corregida")}/><Readout label={tr("Aceptación teórica")} value={pct(alpha)} emphasis/><Readout label={tr("Distancia TV")} value={pct(1-alpha)}/></>}>
    <div style={{padding:'1rem', display:'grid', gap:'1rem'}}>{p.map((v,i)=><div key={i}>
      <div style={{color:'var(--ink)', marginBottom:'.3rem'}}>Token {i+1}: p {pct(v)}, q {pct(q[i])}{""}{tr(", salida")}{" "}{pct(counts[i]/1000)}</div>
      <div style={{height:10, background:'var(--surface-3)', position:'relative'}}><div style={{width:`${v*100}%`,height:10,background:'var(--viz-1)'}} /></div>
      <div style={{height:10, background:'var(--surface-3)', marginTop:3}}><div style={{width:`${q[i]*100}%`,height:10,background:'var(--viz-2)'}} /></div>
      <div style={{height:10, background:'var(--surface-3)', marginTop:3}}><div style={{width:`${counts[i]/10}%`,height:10,background:'var(--viz-5)'}} /></div>
    </div>)}<div style={{color:'var(--ink-2)'}}>{""}{tr("Azul: objetivo p. Naranja: borrador q. Magenta: 1000 salidas corregidas.")}{""}</div></div>
  </Widget>;
}
