import { useState } from 'react';
import { Widget, Toggle, Readout, useWidth, num, r2 } from '@/widgets/kit';
import { base, bridges, normalized } from './lib';

const P=[[0.10,0.25],[0.10,0.75],[0.35,0.25],[0.35,0.75],[0.65,0.25],[0.65,0.75],[0.90,0.25],[0.90,0.75]];

/** El segundo modo normalizado revela el cuello entre dos cliques. */
export default function FiedlerBridges({ locale = 'es' }: { locale?: 'es' | 'en' }) {
  const en = locale === 'en';
  const [active,setActive]=useState([true,false,false,false]); const [ref,w]=useWidth<HTMLDivElement>(500,240); const h=210;
  const edges=[...base,...bridges.filter((_,i)=>active[i])], result=normalized(edges);
  const scale=Math.max(...result.f.map(Math.abs))||1;
  return <Widget locale={locale} layout="bottom" hint={en ? 'Add or remove bridges. With none, zero is repeated and there is no unique Fiedler vector.' : 'Añade o quita puentes. Con ninguno, el cero es múltiple y no hay un vector de Fiedler único.'} onReset={()=>setActive([true,false,false,false])}
    controls={<>{bridges.map(([u,v],i)=><Toggle key={i} label={en ? `Bridge ${u+1} to ${v+1}` : `Puente ${u+1} a ${v+1}`} checked={active[i]} onChange={value=>setActive(active.map((x,j)=>j===i?value:x))}/>)}</>}
    readouts={<><Readout label={en ? 'Bridges' : 'Puentes'} value={String(active.filter(Boolean).length)}/><Readout label={en ? 'Normalized λ₂' : 'λ₂ normalizado'} value={num(result.lambda,4)}/></>}>
    <div ref={ref} style={{minWidth:0}}><svg width={w} height={h} role="img" aria-label={en ? 'Two cliques and bridges, nodes colored by the second eigenvector' : 'Dos cliques y puentes, nodos coloreados por el segundo autovector'}>
      {edges.map(([u,v],i)=>i<base.length?<line key={i} x1={r2(P[u][0]*w)} y1={r2(P[u][1]*h)} x2={r2(P[v][0]*w)} y2={r2(P[v][1]*h)} stroke="var(--line-strong)" strokeWidth="1"/>:<path key={i} d={`M ${r2(P[u][0]*w)} ${r2(P[u][1]*h)} Q ${r2((P[u][0]+P[v][0])*w/2)} ${r2(P[u][1]*h+(P[u][1]<0.5?-55:55))} ${r2(P[v][0]*w)} ${r2(P[v][1]*h)}`} fill="none" stroke="var(--viz-1)" strokeWidth="3"/>)}
      {P.map(([x,y],i)=><g key={i}><circle cx={r2(x*w)} cy={r2(y*h)} r="16" fill={result.f[i]>=0?'var(--div-pos)':'var(--div-neg)'} fillOpacity={r2(0.15+0.6*Math.abs(result.f[i])/scale)} stroke="var(--ink-2)"/><text x={r2(x*w)} y={r2(y*h+4)} textAnchor="middle" fill="var(--ink)" fontSize="12">{i+1}</text></g>)}
    </svg></div>
    <p style={{fontSize:'0.85rem',color:'var(--ink-2)'}}>{en ? 'Blue: negative coordinate; red: positive. The overall sign is arbitrary. Bridges are thick and blue.' : 'Azul: coordenada negativa; rojo: positiva. El signo global es arbitrario. Los puentes son azules y gruesos.'}</p>
    <p style={{fontSize:'0.85rem',color:'var(--ink-2)',overflowWrap:'anywhere'}}>{en ? 'Coordinate by node, rounded to three decimals' : 'Coordenada por nodo, redondeada a tres decimales'}: {result.f.map((value,i)=>`${i+1}: ${num(value,3)}`).join(' · ')}</p>
  </Widget>;
}
