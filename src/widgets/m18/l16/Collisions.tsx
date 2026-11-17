import { useState } from 'react';
import { Widget, Slider, Readout, num } from '@/widgets/kit';

/** Memoria asociativa exacta con características one-hot que colisionan por módulo. */
export default function Collisions() {
  const [m,setM]=useState(4),[n,setN]=useState(8);
  const counts=Array.from({length:m},(_,i)=>Math.floor(n/m)+(i<n%m?1:0));
  const correct=Math.min(m,n);
  return <Widget hint="Cada clave usa la característica clave módulo m. Dentro de una colisión, el desempate elige el valor de índice menor." onReset={()=>{setM(4);setN(8);}}
    controls={<><Slider label="Características m" min={1} max={16} step={1} value={m} onChange={setM} /><Slider label="Pares distintos" min={1} max={32} step={1} value={n} onChange={setN} /></>}
    readouts={<><Readout label="Pares recuperados" value={`${correct} de ${n}`} /><Readout label="Precisión con este desempate" value={`${num(100*correct/n,2)} %`} emphasis /><Readout label="Estado S y z, elementos" value={String(32*m+m)} /></>}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit, minmax(65px, 1fr))',gap:8}}>
      {counts.map((count,i)=><div key={i} style={{padding:8,border:'1px solid var(--line-strong)',borderRadius:6}}><span style={{color:'var(--ink-2)'}}>Rasgo {i}</span><br /><strong>{count}</strong> {count===1?'par':'pares'}</div>)}
    </div>
  </Widget>;
}
