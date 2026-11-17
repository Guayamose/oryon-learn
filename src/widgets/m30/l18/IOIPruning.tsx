import {useState} from 'react';
import {Widget, Slider, Readout, num} from '@/widgets/kit';
import data from './ioi.json';

/** Poda voraz medida sobre siete grupos predefinidos de cabezas. */
export default function IOIPruning(){
 const [i,setI]=useState(0),r=data.pruning[i];
 return <Widget layout="bottom" hint="Mueve el umbral y observa qué grupos se eliminan; el orden de poda está fijado." onReset={()=>setI(0)}
 controls={<Slider label="Umbral KL" value={i} min={0} max={data.pruning.length-1} step={1} onChange={setI} format={v=>String(data.pruning[v].tau)}/>}
 readouts={<><Readout label="Grupos retenidos" value={String(r.remaining_groups)}/><Readout label="KL media" value={num(r.kl,4)}/><Readout label="Diferencia de logits" value={num(r.metric,3)}/></>}>
 <div style={{padding:'1rem',display:'grid',gap:'0.5rem'}}><p>La búsqueda elimina grupos de cabezas, no todas las aristas de GPT-2. Se compara la distribución completa de logits de salida de cuatro prompts con el modelo íntegro.</p>
 {data.pruning.map((v,j)=><button type="button" key={v.tau} onClick={()=>setI(j)} aria-pressed={i===j} style={{textAlign:'left',padding:'0.6rem',color:'var(--ink)',background:i===j?'var(--brand-soft)':'var(--surface-2)',border:'1px solid var(--line)',borderRadius:'var(--r-xs)'}}>τ {v.tau}: {v.remaining_groups} grupos, KL {num(v.kl,4)}</button>)}
 <div>Eliminados: {r.removed.length?r.removed.join(', '):'ninguno'}.</div></div></Widget>;
}
