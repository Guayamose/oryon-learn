import {useState} from 'react';
import {Widget, Slider, Readout, num} from '@/widgets/kit';
import data from './ioi.json';

const groupName=(s:string,en:boolean)=>en?s.split('+').map(x=>({movedoras:'name movers',negativas:'negative',respaldo:'backup',inhibición:'inhibition',duplicado:'duplicate',previo:'previous',inducción:'induction'} as Record<string,string>)[x]??x).join(' + '):s;
/** Poda voraz medida sobre siete grupos predefinidos de cabezas. */
export default function IOIPruning({locale='es'}:{locale?:'es'|'en'}){
 const en=locale==='en';
 const [i,setI]=useState(0),r=data.pruning[i];
 return <Widget layout="bottom" hint={en ? "Move the threshold and observe which groups are removed; the pruning order is fixed." : "Mueve el umbral y observa qué grupos se eliminan; el orden de poda está fijado."} onReset={()=>setI(0)}
 controls={<Slider label={en ? "KL threshold" : "Umbral KL"} value={i} min={0} max={data.pruning.length-1} step={1} onChange={setI} format={v=>String(data.pruning[v].tau)}/>}
 readouts={<><Readout label={en ? "Retained groups" : "Grupos retenidos"} value={String(r.remaining_groups)}/><Readout label={en ? "Mean KL" : "KL media"} value={num(r.kl,4)}/><Readout label={en ? "Logit difference" : "Diferencia de logits"} value={num(r.metric,3)}/></>}>
 <div style={{padding:'1rem',display:'grid',gap:'0.5rem'}}><p>{en ? "The search removes head groups, not all GPT-2 edges. It compares the full output logit distribution for four prompts with the intact model." : "La búsqueda elimina grupos de cabezas, no todas las aristas de GPT-2. Se compara la distribución completa de logits de salida de cuatro prompts con el modelo íntegro."}</p>
 {data.pruning.map((v,j)=><button type="button" key={v.tau} onClick={()=>setI(j)} aria-pressed={i===j} style={{textAlign:'left',padding:'0.6rem',color:'var(--ink)',background:i===j?'var(--brand-soft)':'var(--surface-2)',border:'1px solid var(--line)',borderRadius:'var(--r-xs)'}}>τ {v.tau}: {v.remaining_groups} {en ? "groups" : "grupos"}, KL {num(v.kl,4)}</button>)}
 <div>{en ? 'Removed' : 'Eliminados'}: {r.removed.length?r.removed.map(x=>groupName(x,en)).join(', '):(en?'none':'ninguno')}.</div></div></Widget>;
}
