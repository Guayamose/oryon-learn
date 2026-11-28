import { useState } from 'react';
import { Widget, Slider, Readout, useWidth, r2, num } from '@/widgets/kit';
import { TWO_TRIANGLES } from './lib';

const INITIAL=[1,1,1,-1,-1,-1];
const P=[[0.1,0.25],[0.1,0.75],[0.35,0.5],[0.65,0.5],[0.9,0.25],[0.9,0.75]];

/** Una señal por nodo muestra la suma de discrepancias ponderadas sobre aristas. */
export default function EnergyPainter({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [x,setX]=useState(INITIAL), [bridge,setBridge]=useState(0.3);
  const [ref,w]=useWidth<HTMLDivElement>(500,240); const h=220;
  const edges=TWO_TRIANGLES.map(([u,v,a],i)=>[u,v,i===6?bridge:a]);
  const energy=edges.reduce((s,[u,v,a])=>s+a*(x[u]-x[v])**2,0);
  const norm=x.reduce((s,a)=>s+a*a,0), mean=x.reduce((s,a)=>s+a,0)/x.length;
  return <Widget locale={locale} layout="bottom" hint={en ? 'Paint each node with its slider; weaken the bridge to see where energy concentrates.' : 'Pinta cada nodo con su deslizador; atenúa el puente para ver dónde se concentra la energía.'} onReset={()=>{setX(INITIAL);setBridge(0.3);}}
    controls={<><Slider label={en ? 'Bridge weight' : 'Peso del puente'} value={bridge} min={0} max={1} step={0.1} onChange={setBridge}/>{x.map((v,i)=><Slider key={i} label={en ? `Node ${i+1} signal` : `Señal del nodo ${i+1}`} value={v} min={-1} max={1} step={0.1} onChange={a=>setX(x.map((b,j)=>j===i?a:b))}/>)}</>}
    readouts={<><Readout label={en ? 'Energy' : 'Energía'} value={num(energy,2)}/><Readout label={en ? 'Mean' : 'Media'} value={num(mean,2)}/><Readout label={en ? 'Squared norm' : 'Norma al cuadrado'} value={num(norm,2)}/></>}>
    <div ref={ref} style={{minWidth:0}}><svg width={w} height={h} role="img" aria-label={en ? 'Graph of two triangles with node signals and edge differences' : 'Grafo de dos triángulos con señales en nodos y diferencias en aristas'}>
      {edges.map(([u,v,a],i)=>{const d=a*(x[u]-x[v])**2;return <line key={i} x1={r2(P[u][0]*w)} y1={r2(P[u][1]*h)} x2={r2(P[v][0]*w)} y2={r2(P[v][1]*h)} stroke={a?'var(--viz-5)':'var(--line)'} strokeWidth={1+3*d/4} strokeOpacity={a?0.4+0.6*Math.min(1,d/4):0.4} strokeDasharray={a?undefined:'4 4'}/>;})}
      {P.map(([a,b],i)=><g key={i}><circle cx={r2(a*w)} cy={r2(b*h)} r="18" fill={x[i]>=0?'var(--div-pos)':'var(--div-neg)'} fillOpacity={0.15+0.6*Math.abs(x[i])} stroke="var(--ink-2)"/><text x={r2(a*w)} y={r2(b*h+4)} textAnchor="middle" fill="var(--ink)" fontSize="12">{i+1}</text></g>)}
    </svg></div>
    <p style={{color:'var(--ink-2)',fontSize:'0.85rem'}}>Número: nodo; azul indica señal negativa y rojo positiva. Grosor de arista: contribución ponderada a la energía; una línea discontinua tiene peso cero.</p>
  </Widget>;
}
