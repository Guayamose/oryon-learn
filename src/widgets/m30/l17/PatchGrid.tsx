import type { Locale } from '@/lib/i18n';
import {Fragment, useState} from 'react';
import {Widget, Segmented, Readout, num} from '@/widgets/kit';
import country from './gpt2-patching.json';
import tense from './gpt2-tense-patching.json';
type Kind='residual'|'attention'|'mlp';
type Metric='exact'|'attribution';
/** Barrido medido en una pareja alineada; unidades de diferencia de logits. */
export default function PatchGrid({ locale = 'es' }: { locale?: Locale }) {
 const en = locale === 'en';
 const [kind,setKind]=useState<Kind>('residual');
 const [metric,setMetric]=useState<Metric>('exact');
 const [pair,setPair]=useState<'country'|'tense'>('country');
 const data=pair==='country'?country:tense;
 const [chosen,setChosen]=useState({layer:0,position:3});
 const rows=data.rows.filter(r=>r.kind===kind);
 const row=rows.find(r=>r.layer===chosen.layer&&r.position===chosen.position)!;
 const max=Math.max(...rows.map(r=>Math.abs(r[metric])),0.001);
 return <Widget locale={locale} layout="bottom" hint={en ? "Select a site and compare the exact patch with its gradient approximation. A small initial difference makes normalized recovery unstable." : "Selecciona un sitio y compara el parche exacto con su aproximación de gradiente. Una diferencia inicial pequeña vuelve inestable la recuperación normalizada."} onReset={()=>{setKind('residual');setMetric('exact');setPair('country');setChosen({layer:0,position:3});}}
  controls={<><Segmented label={en ? "Prompt change" : "Cambio en el prompt"} value={pair} onChange={setPair} options={[{value:'country',label:(en ? "Country" : 'País')},{value:'tense',label:(en ? "Tense" : 'Tiempo verbal')}]}/><Segmented label={en ? "Activation" : "Activación"} value={kind} onChange={setKind} options={[{value:'residual',label:'Residual'},{value:'attention',label:(en ? "Attention" : 'Atención')},{value:'mlp',label:'MLP'}]}/><Segmented label={en ? "Show" : "Mostrar"} value={metric} onChange={setMetric} options={[{value:'exact',label:(en ? "Exact" : 'Exacto')},{value:'attribution',label:(en ? "Gradient" : 'Gradiente')}]}/></>}
  readouts={<><Readout label={en ? "Clean metric" : "Métrica limpia"} value={num(data.clean_metric,3)}/><Readout label={en ? "Corrupted metric" : "Métrica corrupta"} value={num(data.corrupt_metric,3)}/><Readout label={en ? "Exact change" : "Cambio exacto"} value={num(row.exact,3)}/><Readout label={en ? "Gradient estimate" : "Estimación de gradiente"} value={num(row.attribution,3)}/><Readout label={en ? "Exact recovery" : "Recuperación exacta"} value={num(row.recovery,3)}/></>}>
  <div style={{padding:'1rem',fontSize:'0.8rem'}}>
   <p>GPT-2 {en?'small':'pequeño'} · {en?'corrupted':'corrupto'}: {data.corrupt} · {en?'clean':'limpio'}: {data.clean}</p>
   <p style={{color:'var(--ink-2)'}}>{en?'Each cell is a logit change (Paris − Rome); blue is positive and red negative. Layers are numbered from 0.':'Cada celda es un cambio de logit (París − Roma); azul positivo, rojo negativo. Capas numeradas desde 0.'}</p>
   <div style={{display:'grid',gridTemplateColumns:'2.2rem repeat(5,minmax(0,1fr))',gap:'0.2rem',alignItems:'center'}}>
    <span>{en?'Layer':'Capa'}</span>{data.corrupt_tokens.map((t,i)=><span key={i} style={{textAlign:'center',overflowWrap:'anywhere'}}>{t.trim()}</span>)}
    {Array.from({length:12},(_,l)=><Fragment key={l}><span>{l}</span>{rows.filter(r=>r.layer===l).map(r=>{const v=r[metric],alpha=0.08+0.4*Math.abs(v)/max;return <button key={r.position} type="button" aria-label={en?`Layer ${l}, position ${r.position}, ${num(v,2)}`:`Capa ${l}, posición ${r.position}, ${num(v,2)}`} aria-pressed={chosen.layer===l&&chosen.position===r.position} onClick={()=>setChosen({layer:l,position:r.position})} style={{border:chosen.layer===l&&chosen.position===r.position?'2px solid var(--ink)':'1px solid var(--line)',borderRadius:'4px',padding:'0.35rem 0',minWidth:0,color:'var(--ink)',background:`color-mix(in srgb, var(${v>=0?'--div-neg':'--div-pos'}) ${Math.round(alpha*100)}%, transparent)`,cursor:'pointer'}}>{num(v,1)}</button>})}</Fragment>)}
   </div>
  </div>
 </Widget>;
}

