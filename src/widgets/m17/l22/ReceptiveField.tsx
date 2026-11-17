import {useState} from 'react';
import {Widget,Slider,Segmented,Readout} from '@/widgets/kit';

export default function ReceptiveField(){
 const [T,setT]=useState(32),[layer,setLayer]=useState(4),[kernel,setKernel]=useState(2),[mode,setMode]=useState('dilated'),[pos,setPos]=useState(31);
 const output=Math.min(pos,T-1),dilation=Array.from({length:layer},(_,i)=>mode==='dilated'?2**i:1);
 let reachable=new Set([output]);for(const d of dilation){const next=new Set<number>();for(const t of reachable)for(let j=0;j<kernel;j++){const p=t-j*d;if(p>=0)next.add(p)}reachable=next}
 const span=1+(kernel-1)*dilation.reduce((a,b)=>a+b,0);let n=0;while(1+(kernel-1)*(2**n-1)<T)n++;
 return <Widget layout="bottom" hint="Los índices calculados son los que pueden influir en esa salida; fuera de la secuencia se usa relleno izquierdo cero." onReset={()=>{setT(32);setLayer(4);setKernel(2);setMode('dilated');setPos(31)}}
  controls={<><Segmented label="Dilatación" value={mode} onChange={setMode} options={[{value:'dilated',label:'1, 2, 4, ...'},{value:'plain',label:'Todas 1'}]}/><Slider label="Longitud T" min={8} max={64} step={1} value={T} onChange={setT}/><Slider label="Capas" min={1} max={6} step={1} value={layer} onChange={setLayer}/><Slider label="Tamaño del kernel" min={2} max={4} step={1} value={kernel} onChange={setKernel}/><Slider label="Posición de salida" min={0} max={T-1} step={1} value={output} onChange={setPos}/></>}
  readouts={<><Readout label="Alcance teórico" value={String(span)}/><Readout label="Entradas válidas alcanzadas" value={`${reachable.size} / ${T}`}/><Readout label="Capas para cubrir T" value={`${n} dilatadas; ${Math.ceil((T-1)/(kernel-1))} sin dilatar`}/></>}>
  <div style={{padding:'1rem'}}><p>Selecciona una salida; se resaltan las entradas de las que puede depender. El campo teórico cuenta el intervalo máximo, incluido el relleno antes del inicio.</p><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(2.1rem,1fr))',gap:4}}>{Array.from({length:T},(_,i)=><button key={i} aria-pressed={i===output} onClick={()=>setPos(i)} title={`Salida ${i}`} style={{padding:'.4rem .1rem',border:i===output?'2px solid var(--viz-2)':'1px solid var(--border)',background:reachable.has(i)?'var(--viz-1)':'var(--surface-2)',color:reachable.has(i)?'var(--surface)':'var(--ink)',borderRadius:4}}>{i}</button>)}</div><p>Una entrada posterior a la salida nunca está resaltada: cambiarla no puede alterar esa salida causal.</p></div>
 </Widget>;
}
