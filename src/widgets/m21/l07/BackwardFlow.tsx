import type { Locale } from '@/lib/i18n';
import {useState} from 'react';
import {Widget,Slider,Segmented,Readout,Player,useStepper} from '@/widgets/kit';

export default function BackwardFlow({ locale = 'es' }: { locale?: Locale }) {
  const en = locale === 'en';
  const [q,setQ]=useState(8),[k,setK]=useState(8),[d,setD]=useState(64),[mode,setMode]=useState<'atomic'|'separado'>('separado');
  const stepper=useStepper(4,{interval:650});
  const partial=q*k*128*d,output=q*128*d;
  return <Widget layout="bottom" hint={en ? "Play through the flow and count the logical dQ elements written under these assumptions." : "Reproduce el flujo y cuenta elementos lógicos escritos de dQ bajo los supuestos indicados."} onReset={()=>{setQ(8);setK(8);setD(64);setMode('separado');stepper.reset();}}
    controls={<><Slider label={en ? "Q blocks" : "Bloques de Q"} min={1} max={16} step={1} value={q} onChange={setQ}/><Slider label={en ? "K blocks" : "Bloques de K"} min={1} max={16} step={1} value={k} onChange={setK}/><Slider label={en ? "Dimension d" : "Dimensión d"} min={16} max={128} step={16} value={d} onChange={setD}/><Segmented label={en ? "Strategy" : "Estrategia"} value={mode} onChange={v=>{setMode(v);stepper.reset();}} options={[{value:'atomic',label:en ? "Atomic accumulation" : "Acumulación atómica"},{value:'separado',label:en ? "Separate kernel" : "Kernel separado"}]}/><Player stepper={stepper} label={s=>en ? `Stage ${s+1} of 4` : `Etapa ${s+1} de 4`}/></>}
    readouts={<><Readout label={en ? "Logical dQ writes" : "Escrituras lógicas dQ"} value={(mode==='atomic'?partial:output).toLocaleString(en ? 'en-US' : 'es-ES')} emphasis/><Readout label={en ? "Contributions per element" : "Contribuciones por elemento"} value={String(k)}/><Readout label={en ? "Summation order" : "Orden de suma"} value={mode==='atomic'?(en ? 'Unspecified' : 'No garantizado'):(en ? 'Local to the program' : 'Local al programa')}/></>}>
    <div style={{display:'flex',gap:'0.6rem',flexWrap:'wrap'}}>{(en ? ['Q, K, V and LSE','Recompute P and dS',mode==='atomic'?'Accumulate dQ atomically':'One kernel per Q block accumulates dQ','Write dK and dV'] : ['Q, K, V y LSE','Recalcular P y dS',mode==='atomic'?'Sumar dQ con atomics':'Kernel por bloque Q: sumar dQ','Escribir dK y dV']).map((v,i)=><div key={v} style={{border:'1px solid var(--line)',borderRadius:'var(--r-sm)',padding:'0.7rem',background:i===stepper.step?'var(--accent-soft)':'var(--surface)'}}>{v}</div>)}</div>
    <p style={{fontSize:'var(--text-xs)',color:'var(--ink-2)'}}>{en ? "In this dense model, Q blocks have 128 rows and every block pair contributes to dQ. It omits edges and masking. An alternative buffer for partial results uses q × k × 128 × d elements before reduction. Physical traffic depends on the types, cache, and compilation." : "Modelo denso con bloques Q de 128 filas, sin bordes ni máscara: cada par produce una contribución dQ. Un buffer de parciales alternativo consume q × k × 128 × d elementos antes de reducir. El tráfico físico depende de tipos, caché y compilación."}</p>
  </Widget>;
}
