import { useState } from 'react';
import { Widget, Segmented, Slider, Toggle, Readout, num } from '@/widgets/kit';

type Query='AD'|'CD';
const events=[{time:1,u:'A',v:'B'},{time:2,u:'B',v:'C'},{time:3,u:'A',v:'C'},{time:4,u:'A',v:'D'},{time:5,u:'C',v:'D'}];
const queries=[{key:'AD',u:'A',v:'D',time:4},{key:'CD',u:'C',v:'D',time:5}];
const nodes=['A','B','C','D','E'];
const seen=(u:string,v:string,until:number,leak:boolean)=>events.some(e=>(leak||e.time<until)&&((e.u===u&&e.v===v)||(e.u===v&&e.v===u)));
export default function TiempoSinFuga({locale='es'}:{locale?:'es'|'en'}) { const en=locale==='en';
  const [query,setQuery]=useState<Query>('AD'); const [cut,setCut]=useState(4); const [leak,setLeak]=useState(false);
  const selected=queries.find(q=>q.key===query)!;
  const visible=events.filter(e=>leak||e.time<cut);
  const memory=Object.fromEntries(nodes.map(n=>[n,visible.filter(e=>e.u===n||e.v===n).length]));
  const pos=queries.map(q=>Number(seen(q.u,q.v,q.time,leak)));
  const neg=queries.map(q=>Number(seen(q.u,'E',q.time,leak)));
  const auc=pos.reduce((s,p)=>s+neg.reduce((a,n)=>a+(p>n?1:p===n ? .5 : 0),0),0)/(pos.length*neg.length);
  return <Widget locale={locale} hint={en?"Move the cutoff and enable leakage; each visible event adds one to its endpoints’ illustrative memory.":"Mueve el corte y activa la fuga; cada evento visible suma uno a la memoria ilustrativa de sus extremos."} onReset={()=>{setQuery('AD');setCut(4);setLeak(false);}}
    controls={<><Segmented label={en?"Pair of interest":"Par de interés"} value={query} onChange={setQuery} options={[{value:'AD',label:'A–D'}, {value:'CD',label:'C–D'}]} /><Slider label={en?"Cutoff time t":"Instante de corte t"} value={cut} min={1} max={6} step={1} onChange={setCut} /><Toggle label={en?"Include past and future":"Incluir pasado y futuro"} checked={leak} onChange={setLeak} /></>}
    readouts={<><Readout label={en?"Memory of A / B / C / D":"Memoria de A / B / C / D"} value={`${memory.A} / ${memory.B} / ${memory.C} / ${memory.D}`} /><Readout label={en?"Pair already visible":"Par ya visible"} value={seen(selected.u,selected.v,cut,leak)?(en?'Yes':'Sí'):'No'} /><Readout label={en?"AUC of two fixed queries":"AUC de dos consultas fijadas"} value={num(auc,2)} /></>}
  >
    <div style={{padding:'1rem',display:'grid',gap:'0.55rem'}}>{events.map(e=>{const shown=leak||e.time<cut;return <div key={e.time} style={{display:'flex',gap:'0.8rem',alignItems:'center',opacity:shown?1:.5}}><strong style={{minWidth:'3rem',color:'var(--viz-1)'}}>t={e.time}</strong><span style={{color:'var(--ink)'}}>{e.u} ↔ {e.v}</span><span style={{marginLeft:'auto',color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{shown?'visible':(en?'hidden':'oculto')}</span></div>})}</div>
    <p style={{padding:'0 1rem',color:'var(--ink-2)',fontSize:'var(--text-sm)'}}>{en?"Memory only counts events; it is not a trained TGN. AUC uses A–D at t=4 and C–D at t=5 as positives, and A–E and C–E as negatives. The detector scores one if the pair is already visible and zero otherwise. After the event, the pair is historical.":"La memoria solo cuenta eventos; no es una TGN entrenada. La AUC usa como positivos A–D en t=4 y C–D en t=5, y como negativos A–E y C–E. El detector puntúa uno si ya ve el par y cero si no. Tras el evento, ese par ya es histórico."}</p>
  </Widget>;
}
