import { useState } from 'react';
import { Widget, Slider, Readout, r2 } from '@/widgets/kit';
import type {Locale} from '@/lib/i18n';

/** Recorre las aristas de un grafo y acumula los valores de origen por destino. */
export default function ScatterGather({locale='es'}:{locale?:Locale}) {
  const english=locale==='en';
  const [step, setStep] = useState(0);
  const edges = [[0, 1], [2, 1], [1, 2], [2, 0]];
  const values = [2, 3, 5];
  const positions = [[85, 80], [260, 65], [175, 210]];
  const sums = [0, 0, 0];
  edges.slice(0, step).forEach(([s, t]) => { sums[t] += values[s]; });
  return <Widget hint={english?'Step through edges and compare the gathered value with the destination sum.':'Avanza arista a arista y compara el valor recogido con la suma en el destino.'} onReset={() => setStep(0)}
    controls={<Slider label={english?'Edges processed':'Aristas procesadas'} value={step} min={0} max={4} step={1} onChange={setStep} />}
    readouts={<><Readout label={english?'Sum at 0':'Suma en 0'} value={String(sums[0])}/><Readout label={english?'Sum at 1':'Suma en 1'} value={String(sums[1])}/><Readout label={english?'Sum at 2':'Suma en 2'} value={String(sums[2])}/><Readout label={english?'Last message':'Último mensaje'} value={step ? `${edges[step-1][0]} → ${edges[step-1][1]}: ${values[edges[step-1][0]]}` : english?'none':'ninguno'}/></>}>
    <svg viewBox="0 0 340 265" role="img" aria-label={english?'Directed graph with accumulated messages':'Grafo dirigido con mensajes acumulados'} style={{width:'100%',maxHeight:300}}>
      <defs><marker id="p04arrow" markerWidth="10" markerHeight="10" refX="9" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 Z" fill="var(--ink-2)"/></marker></defs>
      {edges.map(([s,t], i) => { const [x1,y1]=positions[s], [x2,y2]=positions[t]; const dx=x2-x1, dy=y2-y1, len=Math.hypot(dx,dy); const offset = i===1 || i===2 ? 8 : 0; const ox=-dy/len*offset, oy=dx/len*offset; return <line key={i} x1={r2(x1+dx*25/len+ox)} y1={r2(y1+dy*25/len+oy)} x2={r2(x2-dx*27/len+ox)} y2={r2(y2-dy*27/len+oy)} stroke={i<step?'var(--viz-1)':'var(--line-strong)'} strokeWidth={i===step-1?4:2} markerEnd="url(#p04arrow)"/>; })}
      {positions.map(([x,y], i)=><g key={i}><circle cx={x} cy={y} r="24" fill="var(--surface)" stroke="var(--viz-1)" strokeWidth="2"/><text x={x} y={y-2} textAnchor="middle" fill="var(--ink)" fontSize="14">{i}</text><text x={x} y={y+14} textAnchor="middle" fill="var(--ink-2)" fontSize="11">x={values[i]}</text><text x={x+(i===0?-30:i===1?30:0)} y={y+(i===2?43:-30)} textAnchor="middle" fill="var(--ink)" fontSize="12">{english?'sum':'suma'} {sums[i]}</text></g>)}
    </svg>
  </Widget>;
}
