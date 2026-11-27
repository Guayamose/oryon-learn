import { useState } from 'react';
import { Widget, Select, Readout, useNarrow } from '@/widgets/kit';
const nodes={
 contexto:{name:'RL en contexto',paper:'Algorithm Distillation',link:'https://arxiv.org/abs/2210.14215',base:'POMDP y memoria',question:'¿Generaliza el aprendizaje en contexto a tareas realmente nuevas?'},
 mundo:{name:'Modelos del mundo',paper:'DreamerV3',link:'https://arxiv.org/abs/2301.04104',base:'Modelos latentes y planificación',question:'¿Acumulan errores al planificar en horizontes largos?'},
 offline:{name:'RL offline',paper:'IQL',link:'https://arxiv.org/abs/2110.06169',base:'Soporte, evaluación off-policy',question:'¿Qué valor de una nueva política se puede identificar con los datos?'},
 multi:{name:'Multiagente',paper:'QMIX',link:'https://arxiv.org/abs/1803.11485',base:'Juegos, equilibrio, CTDE',question:'¿Se mantiene la coordinación ante compañeros nuevos?'},
 llm:{name:'RL para LLM',paper:'DeepSeek-R1',link:'https://arxiv.org/abs/2501.12948',base:'PPO, ventajas, verificadores',question:'¿Qué cambia al variar modelo base, presupuesto o verificador?'},
 alpha:{name:'Planificación y autojuego',paper:'AlphaZero',link:'https://arxiv.org/abs/1712.01815',base:'MCTS y suma cero',question:'¿Cómo extender búsqueda y autojuego a información imperfecta?'},
} as const;
type Key=keyof typeof nodes;
export default function FrontierMap(){
 const [selected,setSelected]=useState<Key>('contexto'),[read,setRead]=useState<Key[]>([]);const item=nodes[selected],narrow=useNarrow();
 const coords:Record<Key,[number,number]>={alpha:[100,50],mundo:[310,50],contexto:[520,50],multi:[100,155],offline:[310,155],llm:[520,155]};
 const edges:[Key,Key][]=[['alpha','mundo'],['mundo','contexto'],['alpha','multi'],['mundo','offline'],['offline','llm'],['contexto','llm'],['offline','contexto']];
 return <Widget hint="Elige una línea y marca el artículo como leído durante esta sesión." onReset={()=>{setSelected('contexto');setRead([])}}
 controls={<Select label="Línea" value={selected} onChange={setSelected} options={(Object.keys(nodes) as Key[]).map(value=>({value,label:nodes[value].name}))} />}
 readouts={<><Readout label="Leídas en la sesión" value={`${read.length} / 6`} /><Readout label="Base del módulo" value={item.base} /></>}>
 {!narrow&&<svg viewBox="0 0 620 200" role="img" aria-label="Relaciones temáticas entre seis líneas de investigación" style={{width:'100%',height:'auto'}}>{edges.map(([a,b])=><line key={`${a}-${b}`} x1={coords[a][0]} y1={coords[a][1]} x2={coords[b][0]} y2={coords[b][1]} stroke="var(--line)" strokeWidth="2"/>)}{(Object.keys(nodes) as Key[]).map(key=><g key={key} role="button" tabIndex={0} aria-label={nodes[key].name} onClick={()=>setSelected(key)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(key)}}} style={{cursor:'pointer'}}><rect x={coords[key][0]-82} y={coords[key][1]-18} width="164" height="36" rx="7" fill={key===selected?'var(--brand-soft)':'var(--surface-2)'} stroke="var(--line)"/><text x={coords[key][0]} y={coords[key][1]+5} textAnchor="middle" fontSize="12" fill="var(--ink)">{read.includes(key)?'✓ ':''}{nodes[key].name}</text></g>)}</svg>}
 {narrow&&<div style={{display:'flex',flexWrap:'wrap',gap:'.4rem',padding:'.8rem'}}>{(Object.keys(nodes) as Key[]).map(key=><button type="button" key={key} onClick={()=>setSelected(key)} aria-pressed={key===selected} style={{padding:'.5rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:key===selected?'var(--brand-soft)':'var(--surface)',color:'var(--ink)'}}>{read.includes(key)?'✓ ':''}{nodes[key].name}</button>)}</div>}
 <div style={{padding:'0 .8rem .8rem',color:'var(--ink)',lineHeight:1.5}}><strong>{item.name}</strong><p>{item.question}</p><p><a href={item.link} target="_blank" rel="noreferrer">Artículo: {item.paper}</a></p><button type="button" onClick={()=>setRead(old=>old.includes(selected)?old.filter(x=>x!==selected):[...old,selected])} style={{padding:'.45rem .7rem',border:'1px solid var(--line)',borderRadius:'var(--r-sm)',background:'var(--surface-2)',color:'var(--ink)'}}>{read.includes(selected)?'Marcar pendiente':'Marcar leído'}</button></div>
 </Widget>;
}
