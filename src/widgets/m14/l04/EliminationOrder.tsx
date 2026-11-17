import {useState} from 'react';
import {Widget,Select,Button,Readout,r2} from '@/widgets/kit';
type Graph={points:[number,number][],edges:[number,number][]};
function makeGraph(kind:string):Graph{
 if(kind==='cadena')return {points:Array.from({length:6},(_,i)=>[45+62*i,140]),edges:Array.from({length:5},(_,i)=>[i,i+1])};
 if(kind==='estrella')return {points:[[200,140],...Array.from({length:6},(_,i)=>[r2(200+120*Math.cos(i*Math.PI/3)),r2(140+105*Math.sin(i*Math.PI/3))] as [number,number])],edges:Array.from({length:6},(_,i)=>[0,i+1])};
 if(kind==='arbol')return {points:[[200,35],[110,115],[290,115],[65,220],[155,220],[245,220],[335,220]],edges:[[0,1],[0,2],[1,3],[1,4],[2,5],[2,6]]};
 const points:[number,number][]=[],edges:[number,number][]=[];
 for(let j=0;j<4;j++)for(let i=0;i<4;i++){const k=j*4+i;points.push([80+i*80,35+j*70]);if(i)edges.push([k-1,k]);if(j)edges.push([k-4,k]);}
 return {points,edges};
}
const key=(a:number,b:number)=>a<b?`${a},${b}`:`${b},${a}`;
export default function EliminationOrder(){
 const [kind,setKind]=useState('estrella'),[order,setOrder]=useState<number[]>([]);
 const graph=makeGraph(kind),live=new Set(graph.points.map((_,i)=>i)),edges=new Map(graph.edges.map(([a,b])=>[key(a,b),false]));let width=0,last=0;
 const apply=(v:number)=>{const ns=[...live].filter(u=>u!==v&&edges.has(key(u,v)));last=ns.length;width=Math.max(width,last);for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length;j++){const k=key(ns[i],ns[j]);if(!edges.has(k))edges.set(k,true);}for(const u of ns)edges.delete(key(u,v));live.delete(v);};
 order.forEach(apply);
 const next=()=>{if(!live.size)return;const best=[...live].sort((a,b)=>{const score=(v:number)=>{const ns=[...live].filter(u=>u!==v&&edges.has(key(u,v)));let fill=0;for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length;j++)if(!edges.has(key(ns[i],ns[j])))fill++;return [fill,ns.length,v];};const A=score(a),B=score(b);return A[0]-B[0]||A[1]-B[1]||A[2]-B[2];})[0];setOrder([...order,best]);};
 return <Widget layout="bottom" hint="Pulsa un nodo para eliminarlo. Las aristas de relleno unen sus vecinos aún activos; min-fill elige el nodo que añade menos aristas." onReset={()=>setOrder([])} controls={<><Select label="Grafo" value={kind} onChange={v=>{setKind(v);setOrder([]);}} options={['estrella','cadena','arbol','rejilla'].map(v=>({value:v,label:v==='arbol'?'árbol':v}))}/><Button onClick={next} disabled={!live.size}>Paso min-fill</Button><Button onClick={()=>setOrder([])}>Reiniciar orden</Button></>} readouts={<><Readout label="Orden" value={order.length?order.join(', '): 'ninguno'}/><Readout label="Anchura observada" value={String(width)}/><Readout label="Mayor tabla binaria del cubo" value={String(order.length?2**(width+1):1)}/><Readout label="Vecinos del último nodo" value={String(last)}/></>}>
 <svg viewBox="0 0 400 280" role="img" aria-label="Grafo de eliminación: selecciona un nodo activo" style={{width:'100%',maxHeight:320}}>
 {[...edges].map(([id,fill])=>{const [a,b]=id.split(',').map(Number),[x1,y1]=graph.points[a],[x2,y2]=graph.points[b];return <line key={id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={fill?'var(--viz-2)':'var(--ink-3)'} strokeWidth={fill?3:2} strokeDasharray={fill?'7 4':undefined}/>;})}
 {graph.points.map(([x,y],i)=>live.has(i)&&<g key={i} role="button" aria-label={'Eliminar nodo '+i} tabIndex={0} onClick={()=>setOrder([...order,i])} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setOrder([...order,i]);}}} style={{cursor:'pointer'}}><circle cx={x} cy={y} r={18} fill="var(--viz-1)"/><text x={x} y={y+5} textAnchor="middle" fill="white" fontSize="14">{i}</text></g>)}
 </svg><p style={{color:'var(--ink-2)',fontSize:'.85rem'}}>Todos los nodos son binarios. La línea discontinua señala relleno; el tamaño cuenta la tabla antes de sumar la variable, no memoria medida.</p>
 </Widget>;
}
