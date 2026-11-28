import { useEffect, useRef, useState } from 'react';
import { Widget, Slider, Segmented, Readout, r2 } from '@/widgets/kit';

const ADJ=[[1,3,4],[0,2],[1,3],[0,2],[0]];
const P=[[90,25],[160,55],[130,125],[50,125],[20,25]];
type Node={v:number,parent:number,self:boolean};
function signature(v:number,k:number):string {return k===0?'x':`self(${signature(v,k-1)})[${ADJ[v].map(u=>signature(u,k-1)).sort().join(',')}]`;}

/** Desenrolla dependencias locales con repeticiones y compara árboles en un grafo fijo. */
export default function ComputationTree({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en=locale==='en';
  const [root,setRoot]=useState('0'),[depth,setDepth]=useState(2);const r=Number(root);
  const scroll=useRef<HTMLDivElement>(null);
  const levels:Node[][]=[[{v:r,parent:-1,self:false}]];
  for(let k=0;k<depth;k++) levels.push(levels[k].flatMap((node,i)=>[{v:node.v,parent:i,self:true},...ADJ[node.v].map(v=>({v,parent:i,self:false}))]));
  const width=Math.max(320,...levels.map(a=>a.length*48)), height=(depth+1)*70+15;
  const coords=levels.map((nodes,k)=>nodes.map((_,i)=>[r2((i+0.5)*width/nodes.length),35+k*70]));
  const match=ADJ.map((_,i)=>i).filter(i=>signature(i,depth)===signature(r,depth));
  useEffect(()=>{if(scroll.current)scroll.current.scrollLeft=(scroll.current.scrollWidth-scroll.current.clientWidth)/2;},[root,depth]);
  return <Widget locale={locale} layout="bottom" hint={en ? 'Change root and depth and scroll the tree horizontally. Repeated indices are copies, not new nodes.' : 'Cambia raíz y profundidad y desplaza horizontalmente el árbol. Los índices repetidos son copias, no nodos nuevos.'} onReset={()=>{setRoot('0');setDepth(2);}}
    controls={<><Segmented label={en ? 'Root' : 'Raíz'} value={root} onChange={setRoot} options={[0,1,2,3,4].map(i=>({value:String(i),label:String(i+1)}))}/><Slider label={en ? 'Layers K' : 'Capas K'} value={depth} min={0} max={3} step={1} onChange={setDepth}/></>}
    readouts={<><Readout label={en ? 'Copies in tree' : 'Copias en el árbol'} value={String(levels.reduce((s,a)=>s+a.length,0))}/><Readout label={en ? 'Roots with same tree' : 'Raíces con igual árbol'} value={match.map(i=>i+1).join(', ')}/></>}>
    <svg viewBox="0 0 180 150" width="100%" height="150" role="img" aria-label={en ? 'Five-node undirected base graph' : 'Grafo base no dirigido de cinco nodos'}>
      {ADJ.flatMap((ns,u)=>ns.filter(v=>v>u).map(v=><line key={`${u}-${v}`} x1={P[u][0]} y1={P[u][1]} x2={P[v][0]} y2={P[v][1]} stroke="var(--line-strong)" strokeWidth="2"/>))}
      {P.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r="13" fill={i===r?'var(--accent-soft)':'var(--surface)'} stroke="var(--ink-2)"/><text x={x} y={y+4} textAnchor="middle" fill="var(--ink)" fontSize="11">{i+1}</text></g>)}
    </svg>
    <div ref={scroll} tabIndex={0} aria-label={en ? 'Horizontally scrollable tree' : 'Árbol desplazable horizontalmente'} style={{overflowX:'auto',maxWidth:'100%'}}><svg width={width} height={height} role="img" aria-label={en ? 'Unrolled dependency tree' : 'Árbol desenrollado de dependencias'}>
      {levels.slice(1).flatMap((nodes,k)=>nodes.map((node,i)=><line key={`${k}-${i}`} x1={coords[k][node.parent][0]} y1={coords[k][node.parent][1]} x2={coords[k+1][i][0]} y2={coords[k+1][i][1]} stroke="var(--line-strong)" strokeDasharray={node.self?'4 3':undefined}/>))}
      {levels.flatMap((nodes,k)=>nodes.map((node,i)=><g key={`${k}-${i}`}><circle cx={coords[k][i][0]} cy={coords[k][i][1]} r="13" fill="var(--surface)" stroke="var(--viz-1)"/><text x={coords[k][i][0]} y={coords[k][i][1]+4} textAnchor="middle" fill="var(--ink)" fontSize="11">{node.v+1}</text></g>))}
    </svg></div>
    <p style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>La rama discontinua lleva el estado previo del propio nodo. Igualdad de árboles supone características iniciales idénticas y agregación compartida; no afirma que todos los árboles distintos sean distinguibles.</p>
  </Widget>;
}
