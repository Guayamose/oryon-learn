import { useState } from 'react';
import { Widget, Slider, Segmented, Readout } from '@/widgets/kit';

/** Máscaras y posiciones con pérdida en una secuencia concatenada ilustrativa. */
export default function MaskZoo(){
 const [kind,setKind]=useState<'encoder'|'causal'|'prefix'|'encdec'>('prefix');const [length,setLength]=useState(10);const [prefix,setPrefix]=useState(5);
 const allowed=(i:number,j:number)=>kind==='encoder'?true:kind==='causal'?j<=i:i<prefix?j<prefix:(j<prefix||j<=i);
 const loss=(i:number)=>kind==='encoder'?i===length-1:kind==='causal'?true:i>=prefix;
 const task=kind==='encoder'?'Clasificación':kind==='causal'?'Continuar texto':kind==='prefix'?'Continuar desde prefijo':'Traducción';
 return <Widget layout="bottom" hint="Cambia familia y prefijo. Azul: atención permitida; punto magenta: fila con pérdida en este ejemplo." onReset={()=>{setKind('prefix');setLength(10);setPrefix(5);}}
 controls={<><Segmented label="Familia" value={kind} onChange={setKind} options={[{value:'encoder',label:'Encoder'},{value:'causal',label:'Decoder'},{value:'prefix',label:'Prefijo'},{value:'encdec',label:'Encoder-decoder'}]}/><Slider label="Longitud total" min={4} max={16} step={1} value={length} onChange={v=>{setLength(v);setPrefix(Math.min(prefix,v));}}/><Slider label="Longitud de prefijo o fuente" min={0} max={length} step={1} value={prefix} onChange={setPrefix}/></>}
 readouts={<><Readout label="Tarea de ejemplo" value={task}/><Readout label="Filas con pérdida" value={String(Array.from({length},(_,i)=>loss(i)).filter(Boolean).length)}/></>}>
 <div style={{maxWidth:'34rem',margin:'0 auto',padding:'0.5rem'}}><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:13}}>Columnas: claves</div><div style={{display:'grid',gridTemplateColumns:`1rem repeat(${length},minmax(0,1fr))`,gap:2,marginTop:8}}>{Array.from({length},(_,i)=><div key={i} style={{display:'contents'}}><span aria-label={loss(i)?'fila con pérdida':'sin pérdida'} style={{alignSelf:'center',justifySelf:'center',width:8,height:8,borderRadius:'50%',background:loss(i)?'var(--viz-5)':'var(--surface-3)'}}/>{Array.from({length},(_,j)=><span key={j} title={`consulta ${i}, clave ${j}: ${allowed(i,j)?'permitida':'excluida'}`} style={{aspectRatio:'1',background:allowed(i,j)?'var(--viz-1)':'var(--surface-3)',opacity:allowed(i,j)?0.75:0.55}}/>)}</div>)}</div><div style={{textAlign:'center',color:'var(--ink-2)',fontSize:13,marginTop:8}}>Filas: consultas</div></div>
 </Widget>;
}
