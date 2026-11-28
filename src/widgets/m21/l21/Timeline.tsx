import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Slider, Readout } from '@/widgets/kit';

/** Traza un bloque hipotético: aceptación de prefijo, corrección y retroceso de caché. */
export default function Timeline({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [accepted,setAccepted]=useState(2),[phase,setPhase]=useState(2), k=4;
  return <Widget locale={locale} hint={tr("Avanza desde la propuesta hasta la corrección y cambia cuántos tokens se aceptan. Un rechazo descarta el resto.")} onReset={()=>{setAccepted(2);setPhase(2);}}
    controls={<><Slider label={tr("Prefijo aceptado")} min={0} max={4} step={1} value={accepted} onChange={setAccepted}/><Slider label={tr("Fase: proponer, verificar, emitir")} min={0} max={2} step={1} value={phase} onChange={setPhase}/></>}
    readouts={<><Readout label={tr("Tokens emitidos")} value={String(phase===2?accepted+1:0)} emphasis/><Readout label={tr("Tokens de borrador descartados")} value={String(phase===2?k-accepted:0)}/></>}>
    <div style={{padding:'1rem',display:'grid',gap:'.75rem'}}>
      <div style={{display:'flex',flexWrap:'wrap',gap:'.4rem'}}>{[tr("1. Proponer"),tr("2. Verificar"),tr("3. Emitir y recortar")].map((label,i)=><span key={label} style={{padding:'.35rem',border:'1px solid var(--line)',background:i===phase?'var(--accent-soft)':'var(--surface-2)'}}>{label}</span>)}</div>
      <div>{""}{tr("Propuesta del borrador")}{""}</div><div style={{display:'flex',flexWrap:'wrap',gap:'.4rem'}}>{Array.from({length:k},(_,i)=><span key={i} style={{padding:'.5rem',border:'1px solid var(--line)',background:phase>0&&i<accepted?'var(--surface-2)':'var(--surface-3)'}}>d{i+1}: {phase===0?tr("propuesto"):i<accepted?tr("aceptado"):i===accepted?tr("rechazado"):tr("descartado")}</span>)}</div>
      <div>{phase===0?tr("El borrador propone una continuación."):phase===1?tr("El objetivo calcula las distribuciones en una pasada y se examina el prefijo."):accepted===k?tr("Se emite el token adicional."):tr("Se emite una muestra residual y se recorta la caché al prefijo aceptado.")}</div>
    </div>
  </Widget>;
}
