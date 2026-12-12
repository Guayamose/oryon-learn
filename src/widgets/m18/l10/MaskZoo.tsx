import type { Locale } from '@/lib/i18n';
import { useState } from 'react';
import { Widget, Slider, Segmented, Readout } from '@/widgets/kit';

/** Máscaras y posiciones con pérdida en una secuencia concatenada ilustrativa. */
export default function MaskZoo({ locale = 'es' }: { locale?: Locale } = {}){
  const en = locale === 'en';
  const tr = (spanish: string, english: string) => en ? english : spanish;

 const [kind,setKind]=useState<'encoder'|'causal'|'prefix'|'encdec'>('prefix');const [length,setLength]=useState(10);const [prefix,setPrefix]=useState(5);
 const allowed=(i:number,j:number)=>kind==='encoder'?true:kind==='causal'?j<=i:i<prefix?j<prefix:(j<prefix||j<=i);
 const loss=(i:number)=>kind==='encoder'?i===length-1:kind==='causal'?true:i>=prefix;
 const task=kind==='encoder'?tr("Clasificación", "Classification"):kind==='causal'?tr("Continuar texto", "Continue text"):kind==='prefix'?tr("Continuar desde prefijo", "Continue from prefix"):tr("Traducción", "Translation");
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia familia y prefijo. ✓ permite atención, × la excluye; ● marca una fila con pérdida.", "Change family and prefix. ✓ allows attention, × excludes it; ● marks a row with loss.")} onReset={()=>{setKind('prefix');setLength(10);setPrefix(5);}}
 controls={<><Segmented label={tr("Familia", "Family")} value={kind} onChange={setKind} options={[{value:'encoder',label:'Encoder'},{value:'causal',label:'Decoder'},{value:'prefix',label:tr("Prefijo", "Prefix")},{value:'encdec',label:'Encoder-decoder'}]}/><Slider label={tr("Longitud total", "Total length")} min={4} max={16} step={1} value={length} onChange={v=>{setLength(v);setPrefix(Math.min(prefix,v));}}/><Slider label={tr("Longitud de prefijo o fuente", "Prefix or source length")} min={0} max={length} step={1} value={prefix} onChange={setPrefix}/></>}
 readouts={<><Readout label={tr("Tarea de ejemplo", "Example task")} value={task}/><Readout label={tr("Filas con pérdida", "Rows with loss")} value={String(Array.from({length},(_,i)=>loss(i)).filter(Boolean).length)}/></>}>
 <div style={{maxWidth:'34rem',margin:'0 auto',padding:'0.5rem'}}><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:13}}>{tr("Columnas: claves", "Columns: keys")}</div><div aria-hidden="true" style={{display:'grid',gridTemplateColumns:`1rem repeat(${length},minmax(0,1fr))`,gap:2,marginTop:8}}>{Array.from({length},(_,i)=><div key={i} style={{display:'contents'}}><span style={{alignSelf:'center',justifySelf:'center',color:'var(--ink)'}}>{loss(i)?'●':'–'}</span>{Array.from({length},(_,j)=><span key={j} style={{aspectRatio:'1',display:'grid',placeItems:'center',background:allowed(i,j)?'var(--viz-1)':'var(--surface-3)',color:allowed(i,j)?'var(--viz-surface)':'var(--ink)',fontSize:'clamp(8px, 2vw, 13px)',fontWeight:700}}>{allowed(i,j)?'✓':'×'}</span>)}</div>)}</div><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:13,marginTop:8}}>{tr("Filas: consultas", "Rows: queries")}</div>
 <div style={{overflowX:'auto'}} tabIndex={0}><table style={{width:'100%',fontSize:'var(--text-sm)',textAlign:'left'}}><caption>{tr("Permisos por consulta (índices desde cero)", "Permissions by query (zero-based indices)")}</caption><thead><tr><th scope="col">{tr("Consulta", "Query")}</th><th scope="col">{tr("Claves permitidas", "Allowed keys")}</th><th scope="col">{tr("Pérdida", "Loss")}</th></tr></thead><tbody>{Array.from({length},(_,i)=><tr key={i}><th scope="row">{i}</th><td>{Array.from({length},(_,j)=>j).filter(j=>allowed(i,j)).join(', ') || '—'}</td><td>{loss(i)?tr("Sí", "Yes"):tr("No", "No")}</td></tr>)}</tbody></table></div></div>
 </Widget>;
}
