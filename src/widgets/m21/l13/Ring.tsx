import {useState} from 'react';
import {Widget,Slider,Toggle,Readout,num} from '@/widgets/kit';
const p=4,T=16;
const part=(r:number,z:boolean)=>z?[2*r,2*r+1,14-2*r,15-2*r]:[4*r,4*r+1,4*r+2,4*r+3];
export default function Ring(){
 const [turn,U]=useState(0),[zig,Z]=useState(false),[causal,C]=useState(true);
 const pairs=(r:number,k:number)=>part(r,zig).reduce((a,q)=>a+part(k,zig).filter(x=>!causal||x<=q).length,0);
 const work=Array.from({length:p},(_,r)=>Array.from({length:p},(_,k)=>pairs(r,k)).reduce((a,b)=>a+b,0));
 return <Widget hint="Avanza las vueltas; cada fila conserva sus consultas y recibe un bloque distinto de K/V. El ejemplo usa 16 posiciones y cuatro rangos." onReset={()=>{U(0);Z(false);C(true);}}
 controls={<><Slider label="Vuelta" value={turn} min={0} max={3} step={1} onChange={U}/><Toggle label="Máscara causal" checked={causal} onChange={C}/><Toggle label="Reparto en zigzag" checked={zig} onChange={Z}/></>}
 readouts={<><Readout label="Pares por rango" value={`${Math.min(...work)}–${Math.max(...work)}`}/><Readout label="Pares totales" value={num(work.reduce((a,b)=>a+b,0),0)}/></>}>
 <div style={{padding:'1rem',overflowX:'auto'}}><div style={{minWidth:560}}>{Array.from({length:p},(_,r)=>{
 const q=part(r,zig),source=(r-turn+p)%p,k=part(source,zig),values=Array.from({length:turn+1},(_,i)=>part((r-i+p)%p,zig)).flat().filter(x=>!causal||x<=q[0]).map(x=>Math.cos((q[0]+1)*(x+1)/9)),lse=values.length?Math.max(...values)+Math.log(values.reduce((sum,x)=>sum+Math.exp(x-Math.max(...values)),0)):null;
 return <div key={r} style={{display:'grid',gridTemplateColumns:'70px 1fr 1fr 110px',gap:8,alignItems:'center',padding:'0.6rem',borderBottom:'1px solid var(--border)'}}><strong>GPU {r}</strong><span>Q: {q.join(', ')}</span><span>K/V de GPU {source}: {k.join(', ')}</span><span>{pairs(r,source)} pares</span><small style={{gridColumn:'2 / 5'}}>LSE acumulado para Q={q[0]}: {lse===null?'sin claves válidas':num(lse,3)} (puntuaciones de ejemplo)</small></div>})}</div><p>Desliza para ver todas las columnas. Cada vuelta incorpora otro bloque; el acumulador usa un máximo común y la suma de exponenciales, no un promedio de softmax parciales.</p></div>
 </Widget>;
}
