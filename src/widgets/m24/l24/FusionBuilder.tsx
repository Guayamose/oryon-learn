import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, num } from '@/widgets/kit';
import results from './policy-results.json';
type Mode='early'|'cross'|'film'|'perceiver';
type Mod='imagen'|'lenguaje'|'propiocepción';
const modes={early:'concat',cross:'cross',film:'film'} as const;
export default function FusionBuilder(){
 const [mode,setMode]=useState<Mode>('early'),[imageTokens,setImageTokens]=useState(256),[latents,setLatents]=useState(64),[order,setOrder]=useState<Mod[]>(['imagen','lenguaje','propiocepción']),[enabled,setEnabled]=useState<Record<Mod,boolean>>({imagen:true,lenguaje:true,propiocepción:true});
 const [drag,setDrag]=useState<Mod|null>(null);const n=enabled.imagen?imageTokens:0,t=enabled.lenguaje?16:0,p=enabled.propiocepción?1:0,d=128,total=n+t+p;
 const scores=mode==='early'?total*total:mode==='cross'?n*t:mode==='perceiver'?latents*total+latents*latents:0;
 const flops=mode==='film'?2*n*d:4*scores*d,mem=4*scores/1024/1024;
 const all=enabled.imagen&&enabled.lenguaje&&enabled.propiocepción,blank=!enabled.imagen&&enabled.lenguaje&&enabled.propiocepción;
 const metric=mode==='perceiver'||(!all&&!blank)?null:results[modes[mode]][all?'normal':'blank'];
 const move=(item:Mod,to:number)=>setOrder(prev=>{const next=prev.filter(x=>x!==item);next.splice(to,0,item);return next;});
 return <Widget layout="bottom" hint="Arrastra los bloques o usa las flechas; activa modalidades y elige mecanismo. El coste es una cuenta idealizada de una capa, no el tiempo de las políticas." onReset={()=>{setMode('early');setImageTokens(256);setLatents(64);setOrder(['imagen','lenguaje','propiocepción']);setEnabled({imagen:true,lenguaje:true,propiocepción:true});}}
  controls={<><Segmented label="Mecanismo" value={mode} onChange={setMode} options={[{value:'early',label:'Temprana'},{value:'cross',label:'Cruzada'},{value:'film',label:'FiLM'},{value:'perceiver',label:'Perceiver'}]}/><Slider label="Tokens de imagen" value={imageTokens} min={64} max={4096} step={64} onChange={setImageTokens}/>{mode==='perceiver'&&<Slider label="Latentes" value={latents} min={16} max={128} step={16} onChange={setLatents}/>}</>}
  readouts={<><Readout label="Entradas de atención" value={scores.toLocaleString('es-ES')}/><Readout label="Operaciones aproximadas" value={`${num(flops/1e6,2)} M`}/><Readout label="Suma matrices float32" value={`${num(mem,2)} MiB`}/><Readout label="Éxito medido" value={metric===null?'sin medición':`${num(100*metric,1)} %`}/></>}>
  <div style={{display:'grid',gap:8}}>{order.map((m,i)=><div key={m} draggable onDragStart={()=>setDrag(m)} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(drag)move(drag,i);setDrag(null);}} style={{display:'flex',gap:8,alignItems:'center',padding:10,border:'1px solid var(--border)',borderRadius:8}}><label style={{flex:1}}><input type="checkbox" checked={enabled[m]} onChange={e=>setEnabled(old=>({...old,[m]:e.target.checked}))}/> {m}</label><button type="button" aria-label={`Subir ${m}`} disabled={i===0} onClick={()=>move(m,i-1)}>↑</button><button type="button" aria-label={`Bajar ${m}`} disabled={i===order.length-1} onClick={()=>move(m,i+1)}>↓</button></div>)}</div>
  <p>La atención temprana cuenta (n+t+p)² puntuaciones; cruzada cuenta n·t; Perceiver cuenta L(n+t+p)+L². Para FiLM se cuentan multiplicación y suma por canal. Se usan d=128, 16 tokens de lenguaje y uno propioceptivo; se excluyen proyecciones, MLP y otros costes. La suma de matrices no es memoria pico medida.</p>
  <p>El éxito se evaluó en 200 escenas simuladas retenidas para políticas de concatenación CNN, FiLM o atención cruzada, entrenadas con otras escenas. No se entrenó Perceiver. Solo se midió el caso completo y cámara apagada; cambiar el orden o el número teórico de tokens no cambia esos resultados.</p>
 </Widget>;
}
