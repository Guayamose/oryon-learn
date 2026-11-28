import { useState } from 'react';
import { Widget, Slider, Segmented, Readout, useWidth, r2 } from '@/widgets/kit';

const X=[[1,0],[0,1],[2,1],[1,2],[2,0],[0,2],[1,1],[0,0]];
const EDGES=[[0,1],[2,1],[1,2],[1,3],[3,4],[4,5],[5,6],[6,7],[0,2],[2,3]];
const P=[[0.1,0.25],[0.28,0.25],[0.28,0.75],[0.48,0.25],[0.65,0.25],[0.82,0.25],[0.82,0.75],[0.65,0.75]];

/** Descompone gather, mensaje, reducción y actualización para un grafo pequeño. */
export default function MessageStepper({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en=locale==='en';
  const [phase,setPhase]=useState(0),[edge,setEdge]=useState(1),[mode,setMode]=useState<'sum'|'mean'|'max'>('sum');
  const [ref,w]=useWidth<HTMLDivElement>(500,240);const h=180;
  const [src,dst]=EDGES[edge-1]; const incoming=EDGES.filter(([,v])=>v===dst).map(([u])=>X[u]);
  const agg=[0,1].map(j=>mode==='sum'?incoming.reduce((s,x)=>s+x[j],0):mode==='mean'?incoming.reduce((s,x)=>s+x[j],0)/incoming.length:Math.max(...incoming.map(x=>x[j])));
  const updated=agg.map((v,j)=>v+X[dst][j]);
  const names=en?['Gather','Message','Scatter','Update']:['Gather','Mensaje','Scatter','Actualización'];
  return <Widget locale={locale} layout="bottom" hint={en ? 'Select edge, phase and aggregator. Here the message copies source x and the update adds the previous state.' : 'Selecciona arista, fase y agregador. Aquí el mensaje copia x del origen y la actualización suma el estado previo.'} onReset={()=>{setPhase(0);setEdge(1);setMode('sum');}}
    controls={<><Slider label={en ? 'Edge' : 'Arista'} value={edge} min={1} max={EDGES.length} step={1} onChange={setEdge}/><Slider label={en ? 'Phase' : 'Fase'} value={phase} min={0} max={3} step={1} onChange={setPhase} format={v=>names[v]}/><Segmented label={en ? 'Aggregator' : 'Agregador'} value={mode} onChange={setMode} options={[{value:'sum',label:en?'Sum':'Suma'},{value:'mean',label:en?'Mean':'Media'},{value:'max',label:en?'Maximum':'Máximo'}]}/></>}
    readouts={<><Readout label={en ? 'Source → destination' : 'Origen → destino'} value={`${src+1} → ${dst+1}`}/><Readout label={en ? 'Phase' : 'Fase'} value={names[phase]}/></>}>
    <div ref={ref} style={{minWidth:0}}><svg width={w} height={h} role="img" aria-label={en ? 'Directed graph; the selected edge is highlighted' : 'Grafo dirigido; la arista seleccionada está resaltada'}>
      <defs><marker id="mp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-2)"/></marker></defs>
      {EDGES.map(([u,v],i)=>{const dx=(P[v][0]-P[u][0])*w,dy=(P[v][1]-P[u][1])*h,len=Math.hypot(dx,dy)||1,offset=EDGES.some(([a,b])=>a===v&&b===u)?20:0;const mx=(P[u][0]+P[v][0])*w/2-dy/len*offset,my=(P[u][1]+P[v][1])*h/2+dx/len*offset;return <path key={i} d={`M ${r2(P[u][0]*w+dx/len*15)} ${r2(P[u][1]*h+dy/len*15)} Q ${r2(mx)} ${r2(my)} ${r2(P[v][0]*w-dx/len*17)} ${r2(P[v][1]*h-dy/len*17)}`} fill="none" stroke={i===edge-1?'var(--viz-1)':'var(--line-strong)'} strokeWidth={i===edge-1?3:1} markerEnd="url(#mp-arrow)"/>;})}
      {P.map(([x,y],i)=><g key={i}><circle cx={r2(x*w)} cy={r2(y*h)} r="13" fill="var(--surface)" stroke={i===src||i===dst?'var(--viz-1)':'var(--ink-2)'} strokeWidth="2"/><text x={r2(x*w)} y={r2(y*h+4)} textAnchor="middle" fill="var(--ink)" fontSize="11">{i+1}</text></g>)}
    </svg></div>
    <div style={{fontFamily:'var(--font-mono)',fontSize:'0.85rem',lineHeight:1.8,color:'var(--ink)'}}>
      <div>{en?'x[source]':'x[origen]'} = [{X[src].join(', ')}]</div>
      {phase>=1&&<div>{en?'message =':'mensaje ='} [{X[src].join(', ')}]</div>}
      {phase>=2&&<div>{en?'incoming messages =':'mensajes entrantes ='} {incoming.map(x=>`[${x.join(', ')}]`).join(', ')} → [{agg.map(v=>Number(v.toFixed(2))).join(', ')}]</div>}
      {phase>=3&&<div>{en?'x[destination] + aggregate':'x[destino] + agregado'} = [{updated.map(v=>Number(v.toFixed(2))).join(', ')}]</div>}
    </div>
  </Widget>;
}
