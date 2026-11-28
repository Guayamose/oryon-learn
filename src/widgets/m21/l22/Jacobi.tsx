import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';

/** Itera en paralelo una regla causal de juguete y compara con la secuencia voraz. */
export default function Jacobi({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [iteration,setIteration]=useState(0), n=8;
  const rule=(prefix:number[]) => (prefix.reduce((a,b)=>a+b,0)+1)%3;
  const next=(v:number[])=>v.map((_,i)=>rule(v.slice(0,i)));
  const target:number[]=[]; for(let i=0;i<n;i++) target.push(rule(target));
  let state=[2,2,2,2,2,2,2,2]; for(let i=0;i<iteration;i++) state=next(state);
  let stable=0; while(stable<n && state[stable]===target[stable])stable++;
  return <Widget locale={locale} hint={tr("Avanza las iteraciones. La actualización usa el estado anterior completo; al menos un prefijo correcto adicional queda fijado por paso.")} onReset={()=>setIteration(0)}
    controls={<Slider label={tr("Iteración")} min={0} max={n} step={1} value={iteration} onChange={setIteration}/>}
    readouts={<Readout label={tr("Prefijo que coincide")} value={String(stable)} emphasis/>}>
    <div style={{padding:'1rem',display:'grid',gap:'.8rem'}}><div>{""}{tr("Estado:")}{" "}<span style={{display:'inline-flex',gap:'.25rem',flexWrap:'wrap'}}>{state.map((v,i)=><span key={i} style={{padding:'.25rem',background:i<stable?'var(--accent-soft)':'var(--surface-2)',border:'1px solid var(--line)'}}>{v}</span>)}</span></div><div>{""}{tr("Secuencia voraz:")}{" "}{target.join(' · ')}</div><div style={{color:'var(--ink-2)'}}>{""}{tr("El prefijo sombreado ya coincide y queda fijo. Regla explícita: siguiente token = (1 + suma del prefijo) módulo 3. La inicialización se fija en 2.")}{""}</div></div>
  </Widget>;
}
