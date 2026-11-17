import {useState} from 'react';
import {Widget,Readout,num} from '@/widgets/kit';
type Axis='TP'|'CP'|'PP'|'DP';
const size:Record<Axis,number>={TP:4,CP:1,PP:2,DP:2};
const initial:Axis[]=['TP','CP','PP','DP'];
export default function Mesh(){
 const [order,O]=useState<Axis[]>(initial);
 const coordinate=(i:number,axis:Axis)=>{const stride=order.slice(0,order.indexOf(axis)).reduce((a,x)=>a*size[x],1);return Math.floor(i/stride)%size[axis];};
 function crossing(axis:Axis){
  if(size[axis]===1)return 0;
  const groups=new Map<string,number[]>();
  for(let i=0;i<16;i++){const key=order.filter(x=>x!==axis).map(x=>coordinate(i,x)).join(',');groups.set(key,[...(groups.get(key)||[]),i]);}
  return [...groups.values()].filter(g=>new Set(g.map(i=>Math.floor(i/8))).size>1).length;
 }
 function move(index:number,delta:number){const j=index+delta;if(j<0||j>=order.length)return;const x=[...order];[x[index],x[j]]=[x[j],x[index]];O(x);}
 return <Widget hint="El orden va de índice más rápido a más lento. Grupos con iguales coordenadas salvo el eje elegido forman una colectiva; un grupo cruza si toca ambos nodos." onReset={()=>O(initial)}
 controls={<>{order.map((x,i)=><div key={x} style={{display:'flex',gap:4,alignItems:'center'}}><strong>{x} × {size[x]}</strong><button aria-label={`Mover ${x} antes`} onClick={()=>move(i,-1)} disabled={i===0}>↑</button><button aria-label={`Mover ${x} después`} onClick={()=>move(i,1)} disabled={i===order.length-1}>↓</button></div>)}</>}
 readouts={<><Readout label="Grupos TP entre nodos" value={num(crossing('TP'),0)}/><Readout label="Grupos PP entre nodos" value={num(crossing('PP'),0)}/><Readout label="Grupos DP entre nodos" value={num(crossing('DP'),0)}/></>}>
 <div style={{padding:'1rem'}}><p>Dos nodos, ocho GPU por nodo. Ancho de banda hipotético: 200 GB/s interno y 25 GB/s entre nodos; no se modelan enlaces simultáneos.</p>{[0,1].map(n=><div key={n}><strong>Nodo {n}</strong><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(115px,1fr))',gap:6,margin:'0.5rem 0 1rem'}}>{Array.from({length:8},(_,j)=>{const i=n*8+j;return <div key={i} style={{padding:'0.5rem',background:'var(--surface-2)',borderLeft:'3px solid var(--viz-1)'}}><strong>GPU {i}</strong><br/>{order.map(x=>`${x}${coordinate(i,x)}`).join(' · ')}</div>})}</div></div>)}<p>Las lecturas cuentan grupos que cruzan la frontera, no número de mensajes ni tiempo medido. Cambiar orden cambia la colocación, no el tamaño del clúster.</p></div>
 </Widget>;
}
