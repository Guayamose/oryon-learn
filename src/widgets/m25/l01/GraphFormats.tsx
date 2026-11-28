import { useState } from 'react';
import { Widget, Slider, Readout, Segmented, Button, useWidth, r2 } from '@/widgets/kit';

type Edge = [number, number, number];
const INITIAL: Edge[] = [[0,1,2],[1,2,1],[2,0,3],[2,3,1]];
const INITIAL_POS = [[0.12,0.5],[0.37,0.18],[0.65,0.5],[0.88,0.18]];

/** Edita un grafo dirigido y relaciona sus aristas con COO, CSR y la matriz. */
export default function GraphFormats({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [weight,setWeight]=useState(2), [node,setNode]=useState('0'), [dest,setDest]=useState('1');
  const [edges,setEdges]=useState<Edge[]>(INITIAL), [points,setPoints]=useState<number[][]>(INITIAL_POS);
  const [ref,width]=useWidth<HTMLDivElement>(500,240);
  const source=Number(node), target=Number(dest), h=180;
  const ordered=[...edges].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const indptr=[0]; for(let i=0;i<4;i++) indptr.push(indptr[i]+ordered.filter(e=>e[0]===i).length);
  const indices=ordered.map(e=>e[1]);
  const matrix=Array.from({length:4},(_,i)=>Array.from({length:4},(_,j)=>ordered.find(e=>e[0]===i&&e[1]===j)?.[2]??0));
  const update=()=>{ if(source===target) return; setEdges([...edges.filter(e=>e[0]!==source||e[1]!==target),[source,target,weight]]); };
  return <Widget locale={locale} layout="bottom" hint={en ? 'Select distinct source and destination nodes to edit an edge. Drag nodes to change the drawing while keeping the connections.' : 'Selecciona origen y destino distintos para editar una arista. Arrastra los nodos: el dibujo cambia, las conexiones no.'} onReset={()=>{setWeight(2);setNode('0');setDest('1');setEdges(INITIAL);setPoints(INITIAL_POS);}}
    controls={<><Segmented label={en ? 'Source' : 'Origen'} value={node} onChange={setNode} options={[0,1,2,3].map(i=>({value:String(i),label:String(i)}))}/><Segmented label={en ? 'Destination' : 'Destino'} value={dest} onChange={setDest} options={[0,1,2,3].map(i=>({value:String(i),label:String(i)}))}/><Slider label={en ? 'Edge weight' : 'Peso para insertar'} value={weight} min={1} max={5} step={1} onChange={setWeight}/><Button disabled={source===target} onClick={update}>{en ? 'Add or update' : 'Añadir o actualizar'}</Button><Button onClick={()=>setEdges(edges.filter(e=>e[0]!==source||e[1]!==target))}>{en ? 'Remove' : 'Quitar'}</Button></>}
    readouts={<><Readout label={en ? 'CSR interval' : 'Intervalo CSR'} value={`${indptr[source]}:${indptr[source+1]}`}/><Readout label={en ? 'Outgoing neighbors' : 'Vecinos de salida'} value={indices.slice(indptr[source],indptr[source+1]).join(', ')||(en ? 'none' : 'ninguno')}/></>}>
    <div ref={ref} style={{minWidth:0}}><svg width={width} height={h} role="img" aria-label={en ? 'Directed graph with four nodes' : 'Grafo dirigido con cuatro nodos'}>
      <defs><marker id="m25-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-2)"/></marker></defs>
      {ordered.map(([a,b,w])=>{const [x1,y1]=points[a], [x2,y2]=points[b], dx=(x2-x1)*width,dy=(y2-y1)*h,len=Math.hypot(dx,dy)||1; const offset=ordered.some(e=>e[0]===b&&e[1]===a)?24:0, mx=(x1+x2)*width/2-dy/len*offset, my=(y1+y2)*h/2+dx/len*offset; const path=`M ${r2(x1*width+dx/len*20)} ${r2(y1*h+dy/len*20)} Q ${r2(mx)} ${r2(my)} ${r2(x2*width-dx/len*22)} ${r2(y2*h-dy/len*22)}`; return <g key={`${a}-${b}`}><path d={path} fill="none" stroke={a===source?'var(--viz-1)':'var(--ink-2)'} strokeWidth={a===source?3:1.5} markerEnd="url(#m25-arrow)"/><text x={r2((x1+x2)*width/4+mx/2)} y={r2((y1+y2)*h/4+my/2+(a%2?14:-9))} textAnchor="middle" fill="var(--ink)" fontSize="13" style={{paintOrder:'stroke',stroke:'var(--surface)',strokeWidth:3,strokeLinejoin:'round'}}>{w}</text></g>;})}
      {points.map(([x,y],i)=><g key={i} tabIndex={0} role="button" aria-label={en ? `Node ${i}, position ${Math.round(x*100)}%, ${Math.round(y*100)}%; move with arrow keys` : `Nodo ${i}, posición ${Math.round(x*100)}%, ${Math.round(y*100)}%; mueve con flechas`} style={{cursor:'grab',touchAction:'none'}} onKeyDown={e=>{const moves: Record<string,number[]>={ArrowLeft:[-0.02,0],ArrowRight:[0.02,0],ArrowUp:[0,-0.02],ArrowDown:[0,0.02]}; if(!moves[e.key]) return; e.preventDefault(); const next=points.map(p=>[...p]); next[i]=[Math.max(0.08,Math.min(0.92,x+moves[e.key][0])),Math.max(0.14,Math.min(0.86,y+moves[e.key][1]))]; setPoints(next);}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!e.currentTarget.hasPointerCapture(e.pointerId)) return; const rect=e.currentTarget.ownerSVGElement!.getBoundingClientRect(); const next=points.map(p=>[...p]); next[i]=[Math.max(0.08,Math.min(0.92,(e.clientX-rect.left)/rect.width)),Math.max(0.14,Math.min(0.86,(e.clientY-rect.top)/rect.height))]; setPoints(next);}}><circle cx={r2(x*width)} cy={r2(y*h)} r="17" fill="var(--surface)" stroke={i===source?'var(--viz-1)':'var(--ink-2)'} strokeWidth="2"/><text x={r2(x*width)} y={r2(y*h+5)} textAnchor="middle" fill="var(--ink)" fontSize="14">{i}</text></g>)}
    </svg></div>
    <div style={{overflowX:'auto',fontFamily:'var(--font-mono)',fontSize:'0.8rem',lineHeight:1.8}}>
      <div>{en ? 'Edges' : 'Aristas'}: {ordered.length?ordered.map((e,i)=><span key={i} style={{background:e[0]===source?'var(--accent-soft)':'transparent'}}>({e.join(', ')}) </span>):(en ? 'none' : 'ninguna')}</div>
      <div>edge_index: [{ordered.map((e,i)=><span key={i} style={{background:e[0]===source?'var(--accent-soft)':'transparent'}}>{i?', ':''}{e[0]}</span>)}] / [{ordered.map((e,i)=><span key={i} style={{background:e[0]===source?'var(--accent-soft)':'transparent'}}>{i?', ':''}{e[1]}</span>)}]</div>
      <div>indptr: [{indptr.join(', ')}] | indices: [{indices.join(', ')}]</div>
      <div>data: [{ordered.map(e=>e[2]).join(', ')}]</div><div>{en ? 'Matrix' : 'Matriz'}: {matrix.map((row,i)=><span key={i} style={{background:i===source?'var(--accent-soft)':'transparent'}}>[{row.join(', ')}] </span>)}</div>
    </div>
  </Widget>;
}
