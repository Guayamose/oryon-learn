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
 return <Widget locale={locale} layout="bottom" hint={tr("Cambia familia y prefijo. Azul: atención permitida; punto magenta: fila con pérdida en este ejemplo.", "Change family and prefix. Blue: attention allowed; magenta dot: row with loss in this example.")} onReset={()=>{setKind('prefix');setLength(10);setPrefix(5);}}
 controls={<><Segmented label={tr("Familia", "Family")} value={kind} onChange={setKind} options={[{value:'encoder',label:'Encoder'},{value:'causal',label:'Decoder'},{value:'prefix',label:tr("Prefijo", "Prefix")},{value:'encdec',label:'Encoder-decoder'}]}/><Slider label={tr("Longitud total", "Total length")} min={4} max={16} step={1} value={length} onChange={v=>{setLength(v);setPrefix(Math.min(prefix,v));}}/><Slider label={tr("Longitud de prefijo o fuente", "Prefix or source length")} min={0} max={length} step={1} value={prefix} onChange={setPrefix}/></>}
 readouts={<><Readout label={tr("Tarea de ejemplo", "Example task")} value={task}/><Readout label={tr("Filas con pérdida", "Rows with loss")} value={String(Array.from({length},(_,i)=>loss(i)).filter(Boolean).length)}/></>}>
 <div style={{maxWidth:'34rem',margin:'0 auto',padding:'0.5rem'}}><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:13}}>{tr("Columnas: claves", "Columns: keys")}</div><div style={{display:'grid',gridTemplateColumns:`1rem repeat(${length},minmax(0,1fr))`,gap:2,marginTop:8}}>{Array.from({length},(_,i)=><div key={i} style={{display:'contents'}}><span aria-label={loss(i)?tr("fila con pérdida", "row with loss"):tr("sin pérdida", "no loss")} style={{alignSelf:'center',justifySelf:'center',width:8,height:8,borderRadius:'50%',background:loss(i)?'var(--viz-5)':'var(--surface-3)'}}/>{Array.from({length},(_,j)=><span key={j} title={`${tr("consulta", "query")} ${i}, ${tr("clave", "key")} ${j}: ${allowed(i,j)?tr("permitida", "allowed"):tr("excluida", "excluded")}`} style={{aspectRatio:'1',background:allowed(i,j)?'var(--viz-1)':'var(--surface-3)',opacity:allowed(i,j)?0.75:0.55}}/>)}</div>)}</div><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:13,marginTop:8}}>{tr("Filas: consultas", "Rows: queries")}</div></div>
 </Widget>;
}
