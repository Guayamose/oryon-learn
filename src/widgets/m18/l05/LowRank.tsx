import {useState} from 'react';
import {Widget,Slider,Readout,BarChart} from '@/widgets/kit';
const singular=[1.6,1.2,.8,.4];const tokens=[[1,0,1,0],[0,1,1,0],[-1,0,1,0],[.7,.7,1,.49]];
/** Forma bilineal diagonal de rango controlado y pesos inducidos sobre cuatro tokens. */
export default function LowRank(){const [rank,setRank]=useState(2),[query,setQuery]=useState(0);const vals=singular.map((v,i)=>i<rank?v:0);const scores=tokens.map(k=>tokens[query].reduce((s,x,j)=>s+x*vals[j]*k[j],0)/Math.sqrt(rank));const m=Math.max(...scores),e=scores.map(x=>Math.exp(x-m)),z=e.reduce((a,b)=>a+b,0),p=e.map(x=>x/z);
 return <Widget hint="Sube el rango y elige la consulta. La matriz diagonal es un ejemplo explícito, no un modelo entrenado." onReset={()=>{setRank(2);setQuery(0)}} controls={<><Slider label="dₖ" value={rank} min={1} max={4} step={1} onChange={setRank}/><Slider label="Consulta" value={query+1} min={1} max={4} step={1} onChange={v=>setQuery(v-1)}/></>} readouts={<Readout label="Rango de WQK" value={`${rank}`} emphasis/>}>
 <p style={{fontSize:'.8rem',color:'var(--ink-2)',padding:'0 .5rem'}}>Matriz WQK diagonal de tamaño 4 × 4</p><div style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:2}}>{Array.from({length:16},(_,i)=><span key={i} style={{padding:'.4rem',textAlign:'center',color:'var(--ink)',background:'var(--surface-2)'}}>{i%5===0?vals[i/5].toFixed(1):'0'}</span>)}</div>
 <p style={{fontSize:'.8rem',color:'var(--ink-2)',padding:'0 .5rem'}}>Valores singulares de la forma bilineal</p><BarChart data={vals.map((v,i)=>({label:`σ${i+1}`,value:v}))}/><p style={{fontSize:'.8rem',color:'var(--ink-2)',padding:'0 .5rem'}}>Pesos de la consulta seleccionada</p><BarChart data={p.map((v,i)=>({label:`token ${i+1}`,value:Math.round(v*1000)/1000}))}/>
 </Widget>;
}
