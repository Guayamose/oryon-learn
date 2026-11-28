import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

/** Memoria asociativa exacta con características one-hot que colisionan por módulo. */
export default function Collisions({ locale = 'es' }: { locale?: Locale } = {}) {
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

  const [m,setM]=useState(4),[n,setN]=useState(8);
  const counts=Array.from({length:m},(_,i)=>Math.floor(n/m)+(i<n%m?1:0));
  const correct=Math.min(m,n);
  return <Widget locale={locale} hint={tr("Cada clave usa la característica clave módulo m. Dentro de una colisión, el desempate elige el valor de índice menor.", "Each key uses the key feature modulo m. Within a collision, ties select the value with the smaller index.")} onReset={()=>{setM(4);setN(8);}}
    controls={<><Slider label={tr("Características m", "Features m")} min={1} max={16} step={1} value={m} onChange={setM} /><Slider label={tr("Pares distintos", "Distinct pairs")} min={1} max={32} step={1} value={n} onChange={setN} /></>}
    readouts={<><Readout label={tr("Pares recuperados", "Pairs recovered")} value={`${correct} de ${n}`} /><Readout label={tr("Precisión con este desempate", "Accuracy with this tie-break")} value={`${num(100*correct/n,2)} %`} emphasis /><Readout label={tr("Estado S y z, elementos", "State S and z, elements")} value={String(32*m+m)} /></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(65px, 1fr))',gap:8}}>
      {counts.map((count,i)=><div key={i} style={{padding:8,border:'1px solid var(--line-strong)',borderRadius:6}}><span style={{color:'var(--ink-2)'}}>{tr("Rasgo ", "Feature ")}{i}</span><br /><strong>{count}</strong> {count===1?tr("par", "pair"):tr("pares", "pairs")}</div>)}
    </div>
  </Widget>;
}
