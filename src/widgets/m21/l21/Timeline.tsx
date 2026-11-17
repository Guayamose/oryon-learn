import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';

/** Traza un bloque hipotético: aceptación de prefijo, corrección y retroceso de caché. */
export default function Timeline() {
  const [accepted,setAccepted]=useState(2),[phase,setPhase]=useState(2), k=4;
  return <Widget hint="Avanza desde la propuesta hasta la corrección y cambia cuántos tokens se aceptan. Un rechazo descarta el resto." onReset={()=>{setAccepted(2);setPhase(2);}}
    controls={<><Slider label="Prefijo aceptado" min={0} max={4} step={1} value={accepted} onChange={setAccepted}/><Slider label="Fase: proponer, verificar, emitir" min={0} max={2} step={1} value={phase} onChange={setPhase}/></>}
    readouts={<><Readout label="Tokens emitidos" value={String(phase===2?accepted+1:0)} emphasis/><Readout label="Tokens de borrador descartados" value={String(phase===2?k-accepted:0)}/></>}>
    <div style={{padding:'1rem',display:'grid',gap:'.75rem'}}>
      <div style={{display:'flex',flexWrap:'wrap',gap:'.4rem'}}>{['1. Proponer','2. Verificar','3. Emitir y recortar'].map((label,i)=><span key={label} style={{padding:'.35rem',border:'1px solid var(--line)',background:i===phase?'var(--accent-soft)':'var(--surface-2)'}}>{label}</span>)}</div>
      <div>Propuesta del borrador</div><div style={{display:'flex',flexWrap:'wrap',gap:'.4rem'}}>{Array.from({length:k},(_,i)=><span key={i} style={{padding:'.5rem',border:'1px solid var(--line)',background:phase>0&&i<accepted?'var(--surface-2)':'var(--surface-3)'}}>d{i+1}: {phase===0?'propuesto':i<accepted?'aceptado':i===accepted?'rechazado':'descartado'}</span>)}</div>
      <div>{phase===0?'El borrador propone una continuación.':phase===1?'El objetivo calcula las distribuciones en una pasada y se examina el prefijo.':accepted===k?'Se emite el token adicional.':'Se emite una muestra residual y se recorta la caché al prefijo aceptado.'}</div>
    </div>
  </Widget>;
}
