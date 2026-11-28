import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, BarChart, num } from '@/widgets/kit';

type Mode='base'|'shortcut'|'virtual';
const base=[[0,1],[1,2],[2,0],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,6]];
const pos=[[35,70],[35,130],[90,100],[140,100],[190,100],[240,100],[290,100],[345,70],[345,130],[190,35]];
function matrix(mode:Mode){const n=mode==='virtual'?10:9, edges=[...base,...(mode==='shortcut'?[[1,7]]:[]),...(mode==='virtual'?Array.from({length:9},(_,i)=>[i,9]):[])];
 const A:number[][]=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));for(const [u,v] of edges) A[u][v]=A[v][u]=1;
 const d=A.map(row=>row.reduce((a,b)=>a+b,0)); return {S:A.map((row,i)=>row.map((a,j)=>a/Math.sqrt(d[i]*d[j]))),edges};}
function influence(mode:Mode,k:number,target:number){const {S}=matrix(mode);let row:number[]=S.map((_,i)=>i===target?1:0);for(let t=0;t<k;t++)row=S.map((_,i)=>S.reduce((sum,r,j)=>sum+row[j]*r[i],0));return row;}
/** Sensibilidad exacta para la difusión lineal, con atajo o nodo virtual. */
export default function Sensibilidad({locale='es'}:{locale?:'es'|'en'}){const en=locale==='en';const [k,setK]=useState(6),[target,setTarget]=useState(0),[mode,setMode]=useState<Mode>('base');const row=influence(mode,k,target),{edges}=matrix(mode);
 return <Widget locale={locale} layout="bottom" hint={en?"Choose destination, depth and rewiring; bars are exact derivatives of the linear model.":"Elige destino, profundidad y un recableado; las barras son derivadas exactas del modelo lineal."} onReset={()=>{setK(6);setTarget(0);setMode('base');}} controls={<><Slider label={en?"Destination node":"Nodo destino"} value={target} min={0} max={8} step={1} onChange={setTarget}/><Slider label={en?"Layers":"Capas"} value={k} min={1} max={12} step={1} onChange={setK}/><Segmented label={en?"Graph":"Grafo"} value={mode} onChange={setMode} options={[{value:'base',label:'Original'},{value:'shortcut',label:en?'Shortcut':'Atajo'},{value:'virtual',label:'Virtual'}]}/></>} readouts={<><Readout label={en?"Sensitivity to node 8":"Sensibilidad al nodo 8"} value={num(row[8],6)}/><Readout label={en?"Destination":"Destino"} value={String(target)}/></>}>
 <svg viewBox="0 0 380 170" role="img" aria-label={en?"Two triangles joined by a path":"Dos triángulos unidos por un camino"} style={{width:'100%',maxHeight:200}}>{edges.map(([u,v],i)=><line key={i} x1={pos[u][0]} y1={pos[u][1]} x2={pos[v][0]} y2={pos[v][1]} stroke={i>=base.length?'var(--viz-2)':'var(--ink-3)'} strokeWidth="2"/>)}{pos.slice(0,row.length).map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r={12} fill={i===target?'var(--viz-2)':'var(--viz-surface)'} stroke="var(--viz-1)" strokeWidth="2"/><text x={x} y={y+4} textAnchor="middle" fill="var(--ink)" fontSize="11">{i===9?'V':i}</text></g>)}</svg>
 <style>{'@media (max-width: 500px) { .m25-sensitivity-chart svg g:has(rect) > text:nth-of-type(2) { display: none; } }'}</style>
 <div className="m25-sensitivity-chart"><BarChart data={row.slice(0,9).map((v,i)=>({label:String(i),value:v}))} format={v=>v===0?'0':v<.01?'·':v.toPrecision(2)}/></div>
 <p style={{overflowWrap:'anywhere'}}>{en?'On desktop, bars are labeled with two significant digits; · indicates a value below 0.01. Values by node:':'En escritorio las barras se etiquetan con dos cifras significativas; · indica un valor menor que 0.01. Valores por nodo:'} {row.slice(0,9).map((v,i)=>`${i}: ${num(v,6)}`).join(' · ')}.</p>
 </Widget>;
}
