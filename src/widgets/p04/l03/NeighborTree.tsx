import { useState } from 'react';
import { Widget, Slider, Readout, useWidth, r2, num } from '@/widgets/kit';
import type {Locale} from '@/lib/i18n';

/** Cuenta ocurrencias de un árbol desplegado, sin suponer que los nodos sean únicos. */
export default function NeighborTree({locale='es'}:{locale?:Locale}) {
  const english=locale==='en';
  const [depth,setDepth]=useState(2), [fan,setFan]=useState(3), [batch,setBatch]=useState(64);
  const [ref,width]=useWidth<HTMLDivElement>(500,280);
  const levels=Array.from({length:depth+1},(_,k)=>fan**k);
  const total=levels.reduce((a,b)=>a+b,0)*batch;
  const height=250, x=(i:number,n:number)=>r2(16+(width-32)*(i+.5)/n), y=(k:number)=>r2(25+(height-50)*k/depth);
  return <Widget hint={english?'Increase hops or fan-out. The drawing is a tree for one root; readouts include the whole batch.':'Aumenta saltos o fan-out. El dibujo es un árbol para una raíz, las lecturas incluyen todo el lote.'} onReset={()=>{setDepth(2);setFan(3);setBatch(64);}}
    controls={<><Slider label={english?'Hops':'Saltos'} value={depth} min={1} max={3} step={1} onChange={setDepth}/><Slider label={english?'Neighbors per hop':'Vecinos por salto'} value={fan} min={1} max={4} step={1} onChange={setFan}/><Slider label={english?'Batch seeds':'Semillas del lote'} value={batch} min={1} max={1024} step={1} onChange={setBatch}/></>}
    readouts={<><Readout label={english?'Maximum occurrences':'Ocurrencias máximas'} value={num(total,0)}/><Readout label={english?'float32 features, 64 channels':'Atributos float32, 64 canales'} value={`${num(total*64*4/1e6,2)} MB`}/></>}>
    <div ref={ref} style={{minWidth:0}}><svg width={width} height={height} role="img" aria-label={english?'Dependency tree for one seed':'Árbol de dependencias de una semilla'}>
      {levels.slice(1).flatMap((count,j)=>Array.from({length:count},(_,i)=><line key={`e-${j}-${i}`} x1={x(Math.floor(i/fan),levels[j])} y1={y(j)} x2={x(i,count)} y2={y(j+1)} stroke="var(--ink-3)" strokeWidth="1"/>))}
      {levels.flatMap((count,k)=>Array.from({length:count},(_,i)=><circle key={`n-${k}-${i}`} cx={x(i,count)} cy={y(k)} r={count>32?1.7:4} fill={k===0?'var(--viz-1)':'var(--viz-2)'} />))}
    </svg></div>
    <div style={{color:'var(--ink-2)',fontSize:'var(--text-xs)',textAlign:'center'}}>{english?'One root · branches may share actual nodes':'Una raíz · las ramas pueden compartir nodos reales'}</div>
  </Widget>;
}
