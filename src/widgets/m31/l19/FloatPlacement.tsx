import type { Locale } from '@/lib/i18n';
import { english } from './translations';
import { useState } from 'react';
import { Widget, Select, Slider, Readout, Legend } from '@/widgets/kit';

/** Simulación didáctica de capacidad, no reproducción del algoritmo de TeX. */
export default function FloatPlacement({ locale = 'es' }: { locale?: Locale } = {}) {
const en = locale === 'en'; const tr = (text: string) => en ? (english[text] ?? text) : text;

  const [height,setHeight]=useState(40); const [where,setWhere]=useState('h');
  const remaining=35; const page=where==='h' && height<=remaining ? 1 : 2;
  const position=page===1?tr("hueco restante"):where==='b'?tr("pie de página siguiente"):where==='p'?tr("página de flotantes"):tr("parte superior de página siguiente");
  return <Widget locale={locale} layout="bottom" hint={tr("Cambia tamaño y preferencia. Es una simulación de capacidad, no el algoritmo completo de LaTeX.")} onReset={()=>{setHeight(40);setWhere('h');}} controls={<><Slider label={tr("Altura del flotante (% de página)")} value={height} min={10} max={90} step={5} onChange={setHeight}/><Select label={tr("Primera preferencia")} value={where} onChange={setWhere} options={[{value:'h',label:tr("h: aquí")}, {value:'t',label:tr("t: arriba")}, {value:'b',label:tr("b: abajo")}, {value:'p',label:tr("p: página de flotantes")}]}/></>} readouts={<><Readout label={tr("Página simulada")} value={String(page)}/><Readout label={tr("Posición")} value={position}/></>}>
    <Legend items={[{label:tr("Texto"),color:'var(--surface-3)',kind:'area'},{label:tr("Flotante"),color:'var(--viz-1)',kind:'area'}]} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'1rem'}}>{[1,2].map(p=><div key={p} style={{minWidth:0,border:'1px solid var(--line)',height:220,position:'relative',background:'var(--surface)'}}><span style={{position:'absolute',top:4,left:6,zIndex:1,background:'var(--surface)',padding:'2px 4px'}}>{""}{tr("Página")}{" "}{p}</span>{p===1 && <div style={{position:'absolute',left:'8%',right:'8%',top:'15%',height:'50%',background:'var(--surface-3)'}} />}{p===page && <div style={{position:'absolute',left:'8%',right:'8%',height:`${height}%`,top:p===1?'65%':where==='b'?`${100-height}%`:'5%',background:'var(--viz-1)',opacity:0.55}} />}</div>)}</div>
  </Widget>;
}
