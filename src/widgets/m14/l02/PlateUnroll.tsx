import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Readout, Segmented, r2 } from '@/widgets/kit';
import { useWidgetLocale } from '@/widgets/kit/locale';

/** Despliega las copias de una mezcla finita y distingue parámetros compartidos y datos locales. */
export default function PlateUnroll({ locale: localeOverride }: { locale?: Locale } = {}) {
  const en = useWidgetLocale(localeOverride) === 'en';
  const [n,setN]=useState(3), [k,setK]=useState(2);
  const [view,setView]=useState<'unrolled'|'plate'>('unrolled');
  return <Widget locale={localeOverride} layout="bottom" hint={en ? 'Change N and K: component parameters are shared across observations, while zᵢ and xᵢ repeat for each datum.' : 'Cambia N y K: los parámetros de componente se comparten entre observaciones, mientras zᵢ y xᵢ se replican por dato.'} onReset={()=>{setN(3);setK(2);setView('unrolled');}} controls={<><Segmented label={en ? 'Representation' : 'Representación'} value={view} onChange={setView} options={[{value:'unrolled',label:en ? 'Unrolled' : 'Desplegada'},{value:'plate',label:en ? 'Plates' : 'Placas'}]}/><Slider label={en ? 'Observations N' : 'Observaciones N'} value={n} min={1} max={6} step={1} onChange={setN}/><Slider label={en ? 'Components K' : 'Componentes K'} value={k} min={1} max={5} step={1} onChange={setK}/></>} readouts={<><Readout label={en ? 'Assignments and data' : 'Asignaciones y datos'} value={`${n} + ${n}`}/><Readout label={en ? 'Component parameters' : 'Parámetros de componente'} value={String(k)}/></>}>
    {view === 'plate' ? <svg viewBox="70 0 400 250" role="img" aria-label={en ? 'Plate notation for a finite mixture' : 'Notación de placas para una mezcla finita'} style={{width:'100%',minHeight:180}}>
      <defs><marker id="plate-mini-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-3)"/></marker></defs>
      <rect x="310" y="15" width="135" height="65" fill="none" stroke="var(--line-strong)"/><text x="430" y="72" fill="var(--ink-2)">K</text>
      <rect x="190" y="105" width="200" height="125" fill="none" stroke="var(--line-strong)"/><text x="375" y="222" fill="var(--ink-2)">N</text>
      <line x1="129" y1="50" x2="247" y2="128" stroke="var(--line-strong)" markerEnd="url(#plate-mini-arrow)"/><line x1="270" y1="162" x2="270" y2="185" stroke="var(--line-strong)" markerEnd="url(#plate-mini-arrow)"/><line x1="355" y1="59" x2="290" y2="185" stroke="var(--line-strong)" markerEnd="url(#plate-mini-arrow)"/>
      <circle cx="115" cy="40" r="18" fill="var(--viz-surface)" stroke="var(--line-strong)"/><text x="115" y="45" textAnchor="middle" fill="var(--ink)">π</text>
      <circle cx="365" cy="42" r="18" fill="var(--viz-surface)" stroke="var(--line-strong)"/><text x="365" y="47" textAnchor="middle" fill="var(--ink)">θk</text>
      <circle cx="270" cy="145" r="18" fill="var(--viz-surface)" stroke="var(--viz-1)"/><text x="270" y="150" textAnchor="middle" fill="var(--ink)">zi</text>
      <circle cx="270" cy="203" r="18" fill="var(--surface-3)" stroke="var(--viz-5)"/><text x="270" y="208" textAnchor="middle" fill="var(--ink)">xi</text>
    </svg> : <>
    <svg viewBox={'0 0 '+Math.max(270,188+75*(k-1),93+95*(n-1))+' 250'} role="img" aria-label={en ? 'Unrolled finite-mixture graph' : 'Grafo desplegado de mezcla finita'} style={{width:'100%',minHeight:180,maxHeight:360}}>
      <defs><marker id="plate-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="var(--ink-3)"/></marker></defs>
      {Array.from({length:k},(_,j)=>Array.from({length:n},(_,i)=>{const tx=150+j*75, x=55+i*95, dx=x-tx, dy=160, len=Math.hypot(dx,dy);return <line key={j+'-'+i} x1={r2(tx+dx*18/len)} y1={r2(35+dy*18/len)} x2={r2(x-dx*18/len)} y2={r2(195-dy*18/len)} stroke="var(--line-strong)" strokeOpacity=".45" markerEnd="url(#plate-arrow)"/>;}))}
      {Array.from({length:n},(_,i)=>{const x=55+i*95, dx=x-55, dy=75, len=Math.hypot(dx,dy);return <g key={i}><line x1={r2(55+dx*18/len)} y1={r2(35+dy*18/len)} x2={r2(x-dx*18/len)} y2={r2(110-dy*18/len)} stroke="var(--line-strong)" markerEnd="url(#plate-arrow)"/><line x1={x} y1="128" x2={x} y2="181" stroke="var(--line-strong)" markerEnd="url(#plate-arrow)"/><circle cx={x} cy="110" r="18" fill="var(--viz-surface)" stroke="var(--viz-1)" strokeWidth="2"/><text x={x} y="115" textAnchor="middle" fill="var(--ink)">{'z'+(i+1)}</text><circle cx={x} cy="200" r="18" fill="var(--surface-3)" stroke="var(--viz-5)" strokeWidth="2"/><text x={x} y="205" textAnchor="middle" fill="var(--ink)">{'x'+(i+1)}</text></g>;})}
      <circle cx="55" cy="35" r="18" fill="var(--viz-surface)" stroke="var(--line-strong)"/><text x="55" y="40" textAnchor="middle" fill="var(--ink)">π</text>
      {Array.from({length:k},(_,j)=><g key={j}><circle cx={150+j*75} cy="35" r="18" fill="var(--viz-surface)" stroke="var(--line-strong)"/><text x={150+j*75} y="40" textAnchor="middle" fill="var(--ink)">{'θ'+(j+1)}</text></g>)}
    </svg></>}<div style={{color:'var(--ink-2)',fontSize:'.85rem'}}>{en ? 'The K parameters θ are parents of every observation: assignment zᵢ determines which one is used. Shaded circles are observed data.' : 'Los K parámetros θ son padres de cada observación: la asignación zᵢ determina cuál se usa. Los círculos sombreados son datos observados.'}</div>
  </Widget>;
}
